"""
Client Gemini dùng chung + API /api/ai/generate (proxy AI cho trang Giáo án).
Key chỉ nằm ở server (biến môi trường GEMINI_API_KEY), trình duyệt không bao giờ thấy.
"""
import base64
import io
import json
import re
import time
from collections import defaultdict, deque
from typing import Deque, Dict, List, Optional

import requests
from fastapi import APIRouter, Depends, HTTPException
from PIL import Image
from pydantic import BaseModel, Field

import config
from firebase_auth import CurrentUser, require_user

ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class GeminiError(RuntimeError):
    pass


def enabled() -> bool:
    return bool(config.GEMINI_API_KEY)


def image_part(img: Image.Image, quality: int = 85) -> dict:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=quality)
    return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}}


def _first_text(resp: dict) -> str:
    try:
        parts = resp["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts)
    except (KeyError, IndexError, TypeError):
        return ""


def generate(
    parts: List[dict],
    model: str,
    *,
    json_schema: Optional[dict] = None,
    json_mode: bool = False,
    temperature: Optional[float] = None,
    max_output_tokens: Optional[int] = None,
    retries: int = 2,
    timeout: int = 60,
) -> str:
    """Gọi Gemini, trả về text. json_schema/json_mode bật structured output."""
    if not enabled():
        raise GeminiError("Chưa cấu hình GEMINI_API_KEY trên server.")

    gen_cfg: dict = {}
    if temperature is not None:
        gen_cfg["temperature"] = temperature
    if max_output_tokens:
        gen_cfg["maxOutputTokens"] = max_output_tokens
    if json_schema or json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    if json_schema:
        gen_cfg["responseSchema"] = json_schema

    payload = {"contents": [{"role": "user", "parts": parts}]}
    if gen_cfg:
        payload["generationConfig"] = gen_cfg

    last_error = ""
    for attempt in range(retries):
        try:
            r = requests.post(
                ENDPOINT.format(model=model),
                headers={"x-goog-api-key": config.GEMINI_API_KEY},
                json=payload,
                timeout=timeout,
            )
            if r.status_code == 200:
                text = _first_text(r.json())
                if text:
                    return text
                last_error = "Gemini trả về rỗng"
            else:
                last_error = f"HTTP {r.status_code}: {r.text[:200]}"
                if r.status_code in (400, 401, 403, 404):
                    break
        except requests.RequestException as e:
            last_error = str(e)
        if config.LOG_GEMINI:
            print(f"[Gemini] attempt {attempt + 1} failed: {last_error}")
        time.sleep(1)
    raise GeminiError(last_error or "Không gọi được Gemini")


def parse_json_loose(text: str):
    """Parse JSON, chấp nhận cả trường hợp bị bọc trong ```json ... ```."""
    if not text:
        return None
    cleaned = re.sub(r"```(?:json)?", "", text, flags=re.I).strip("` \n\t")
    try:
        return json.loads(cleaned)
    except ValueError:
        m = re.search(r"\{.*\}", cleaned, flags=re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except ValueError:
                return None
    return None


def classify_crop(crop: Image.Image, allowed_labels: List[str]) -> Optional[dict]:
    """Phân loại 1 vật thể (kiểm tra lại box YOLO). Trả {"label","confidence","reason"} hoặc None."""
    schema = {
        "type": "OBJECT",
        "properties": {
            "label": {"type": "STRING", "enum": allowed_labels},
            "confidence": {"type": "NUMBER"},
            "reason": {"type": "STRING"},
        },
        "required": ["label", "confidence"],
    }
    prompt = (
        "You classify recyclable waste. Look at the object in the image and pick exactly one label "
        "from the allowed list. confidence is 0..1. reason is at most 12 words."
    )
    try:
        text = generate(
            [{"text": prompt}, image_part(crop)],
            config.GEMINI_VERIFY_MODEL,
            json_schema=schema,
            temperature=0.0,
            max_output_tokens=200,
            timeout=20,
        )
        obj = parse_json_loose(text)
        if isinstance(obj, dict) and obj.get("label") in allowed_labels:
            return {
                "label": obj["label"],
                "confidence": float(obj.get("confidence") or 0.0),
                "reason": str(obj.get("reason") or ""),
            }
    except GeminiError as e:
        if config.LOG_GEMINI:
            print(f"[Gemini] classify failed: {e}")
    return None


# ---------------------------------------------------------------------------
# API /api/ai/generate (cho trang Giáo án)
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/ai", tags=["ai"])
# shortcut: bộ đếm nằm trong RAM, khởi động lại server là về 0; chạy nhiều server thì chuyển sang Firestore/Redis.
_calls: Dict[str, Deque[float]] = defaultdict(deque)
_verify_calls: Deque[float] = deque()


def _take(q: Deque[float], limit: int) -> bool:
    """Cửa sổ trượt 1 giờ: còn lượt thì ghi nhận và trả True."""
    now = time.time()
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(now)
    return True


def verify_budget_ok() -> bool:
    return _take(_verify_calls, config.GEMINI_VERIFY_PER_HOUR)


def _rate_limit(uid: str):
    if not _take(_calls[uid], config.AI_CALLS_PER_HOUR):
        raise HTTPException(429, "Bạn dùng AI hơi nhiều, vui lòng thử lại sau ít phút.")


class GenerateBody(BaseModel):
    prompt: str = Field(..., max_length=60_000)
    image_base64: Optional[str] = Field(default=None, max_length=12_000_000)
    json_mode: bool = False


@router.post("/generate")
def api_generate(body: GenerateBody, user: CurrentUser = Depends(require_user)):
    _rate_limit(user.uid)
    parts = [{"text": body.prompt}]
    if body.image_base64:
        data = body.image_base64.split(",", 1)[-1]
        parts.append({"inline_data": {"mime_type": "image/jpeg", "data": data}})
    try:
        text = generate(parts, config.GEMINI_LESSON_MODEL, json_mode=body.json_mode, timeout=120)
    except GeminiError as e:
        raise HTTPException(502, f"AI đang bận hoặc lỗi: {e}")
    return {"text": text}
