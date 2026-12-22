"""
Xưởng ý tưởng (/api/ai/idea): học sinh tả ý tưởng (kèm hình vẽ tay nếu có) → AI trả bản phác thảo
SVG + tên, vật liệu, các bước, STEAM, an toàn. Trang web cho sửa rồi mới đăng.
SVG được lọc (bỏ script, sự kiện on*, liên kết ngoài) và trang chỉ hiển thị qua <img>.
"""
import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import config
from firebase_auth import CurrentUser, require_user
from gemini_ai import GeminiError, _rate_limit, generate, parse_json_loose

MAX_SVG = 40_000


def clean_svg(svg: str) -> Optional[str]:
    s = (svg or "").strip()
    m = re.search(r"<svg\b.*</svg>", s, flags=re.S | re.I)
    if not m or len(m.group(0)) > MAX_SVG:
        return None
    s = m.group(0)
    s = re.sub(r"<\s*(script|foreignObject|iframe|image|use|a)\b.*?(</\s*\1\s*>|/>)", "", s, flags=re.S | re.I)
    s = re.sub(r"\son\w+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", s, flags=re.I)
    s = re.sub(r"(xlink:)?href\s*=\s*(\"[^\"]*\"|'[^']*')", "", s, flags=re.I)
    s = re.sub(r"url\(\s*['\"]?(?!#)[^)]*\)", "none", s, flags=re.I)
    if "xmlns=" not in s[:200]:
        s = s.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
    return s


def _list(v, n=8) -> List[str]:
    return [str(x)[:200] for x in (v if isinstance(v, list) else []) if x][:n]


class IdeaBody(BaseModel):
    idea: str = Field(min_length=5, max_length=800)
    materials: List[str] = Field(default_factory=list, max_length=12)
    sketch_base64: Optional[str] = Field(default=None, max_length=3_000_000)


PROMPT = """Bạn là cô giáo STEAM vui tính, giúp học sinh 6–15 tuổi biến ý tưởng thành dự án tái chế.
Ý tưởng của em: "{idea}"
Vật liệu em có: {materials}
{sketch}
Trả về JSON với các khoá:
"title": tên dự án ngắn, vui (tối đa 6 từ),
"summary": 1 câu giải thích dự án,
"materials": mảng vật liệu tái chế + dụng cụ (kèm số lượng),
"steps": 4–6 bước ngắn, mỗi bước một câu, bước đầu luôn là làm sạch vật liệu,
"steam": mảng chữ cái trong S,T,E,A,M mà dự án rèn luyện,
"science": 1 câu kiến thức khoa học trong dự án,
"safety": mảng lưu ý an toàn (dao, keo nóng, vật nhọn... nếu có),
"svg": bản phác thảo sản phẩm hoàn thiện dạng SVG viewBox="0 0 400 300", nét đơn giản kiểu vẽ tay,
       nhiều màu tươi, nền trắng, có ghi chú tên bộ phận bằng <text>, không dùng ảnh hay script.
Viết tiếng Việt, câu ngắn, dễ hiểu cho trẻ em."""


router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/idea")
def api_idea(body: IdeaBody, user: CurrentUser = Depends(require_user)):
    _rate_limit(user.uid)
    parts = [{"text": PROMPT.format(
        idea=body.idea.strip(),
        materials=", ".join(m[:40] for m in body.materials) or "chưa chọn",
        sketch="Em có gửi kèm hình vẽ tay: hãy giữ ý tưởng hình dáng trong hình." if body.sketch_base64 else "",
    )}]
    if body.sketch_base64:
        parts.append({"inline_data": {"mime_type": "image/png", "data": body.sketch_base64.split(",", 1)[-1]}})
    try:
        data = parse_json_loose(generate(parts, config.GEMINI_LESSON_MODEL, json_mode=True, timeout=120))
    except GeminiError as e:
        raise HTTPException(502, f"AI đang bận: {e}")
    if not isinstance(data, dict):
        raise HTTPException(502, "AI trả về sai định dạng, em thử lại nhé.")
    return {
        "title": str(data.get("title") or "Dự án của em")[:80],
        "summary": str(data.get("summary") or "")[:300],
        "materials": _list(data.get("materials"), 12),
        "steps": _list(data.get("steps"), 8),
        "steam": "".join(c for c in "STEAM" if c in "".join(map(str, data.get("steam") or []))),
        "science": str(data.get("science") or "")[:300],
        "safety": _list(data.get("safety"), 6),
        "svg": clean_svg(str(data.get("svg") or "")),
    }
