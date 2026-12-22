"""
Xưởng ý tưởng (/api/ai/idea): học sinh tả ý tưởng (kèm hình vẽ tay nếu có) → AI trả bản phác thảo
SVG + tên, vật liệu, các bước, STEAM, an toàn. Trang web cho sửa rồi mới đăng.
SVG được lọc (bỏ script, sự kiện on*, liên kết ngoài) và trang chỉ hiển thị qua <img>.
"""
import re
from typing import List, Optional
from xml.etree import ElementTree

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import config
from firebase_auth import CurrentUser, require_verified_user
from gemini_ai import AI_UNAVAILABLE, GeminiError, _rate_limit, generate, image_part, parse_json_loose
from image_input import read_base64_image

MAX_SVG = 40_000
SVG_NS = "http://www.w3.org/2000/svg"
SHAPES = {"svg", "g", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text", "tspan", "title", "desc"}
ATTRIBUTES = {
    "viewBox", "width", "height", "x", "y", "cx", "cy", "r", "rx", "ry", "d", "points",
    "x1", "y1", "x2", "y2", "transform", "fill", "fill-opacity", "stroke", "stroke-width",
    "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "font-size",
    "font-family", "font-weight", "text-anchor", "dominant-baseline",
}


def clean_svg(svg: str) -> Optional[str]:
    s = (svg or "").strip()
    m = re.search(r"<svg\b.*</svg>", s, flags=re.S)
    if not m or len(m.group(0)) > MAX_SVG or "<!" in m.group(0):
        return None
    try:
        root = ElementTree.fromstring(m.group(0))
    except ElementTree.ParseError:
        return None

    def copy_shape(node, depth=0):
        tag = node.tag.removeprefix(f"{{{SVG_NS}}}")
        if tag not in SHAPES or depth > 16:
            return None
        attributes = {k: v for k, v in node.attrib.items() if k in ATTRIBUTES}
        for color in ("fill", "stroke"):
            if color in attributes and not re.fullmatch(
                r"#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgba?\([0-9.,% ]+\)", attributes[color]
            ):
                del attributes[color]
        result = ElementTree.Element(tag, attributes)
        result.text = node.text
        for child in node:
            safe_child = copy_shape(child, depth + 1)
            if safe_child is not None:
                safe_child.tail = child.tail
                result.append(safe_child)
        return result

    cleaned = copy_shape(root)
    if cleaned is None or cleaned.tag != "svg":
        return None
    cleaned.set("xmlns", SVG_NS)
    return ElementTree.tostring(cleaned, encoding="unicode")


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
def api_idea(body: IdeaBody, user: CurrentUser = Depends(require_verified_user)):
    sketch = read_base64_image(body.sketch_base64, max_side=1024) if body.sketch_base64 else None
    _rate_limit(user.uid)
    parts = [{"text": PROMPT.format(
        idea=body.idea.strip(),
        materials=", ".join(m[:40] for m in body.materials) or "chưa chọn",
        sketch="Em có gửi kèm hình vẽ tay: hãy giữ ý tưởng hình dáng trong hình." if body.sketch_base64 else "",
    )}]
    if sketch:
        parts.append(image_part(sketch))
    try:
        data = parse_json_loose(generate(parts, config.GEMINI_LESSON_MODEL, json_mode=True, timeout=75, max_output_tokens=8192))
    except GeminiError as e:
        raise HTTPException(502, AI_UNAVAILABLE) from e
    if not isinstance(data, dict):
        raise HTTPException(502, "AI trả về sai định dạng, em thử lại nhé.")
    return {
        "title": str(data.get("title") or "Dự án của em")[:80],
        "summary": str(data.get("summary") or "")[:300],
        "materials": _list(data.get("materials"), 12),
        "steps": _list(data.get("steps"), 8),
        "steam": "".join(c for c in "STEAM" if c in str(data.get("steam") or "")),
        "science": str(data.get("science") or "")[:300],
        "safety": _list(data.get("safety"), 6),
        "svg": clean_svg(str(data.get("svg") or "")),
    }
