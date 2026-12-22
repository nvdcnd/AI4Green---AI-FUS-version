"""
Client Gemini và giới hạn ngân sách AI dùng chung.
Key chỉ nằm ở server (biến môi trường GEMINI_API_KEY), trình duyệt không bao giờ thấy.
"""
import base64
import io
import json
import re
import time
from collections import deque
from threading import Lock
from typing import Deque, Dict, List, Optional

import requests
from fastapi import HTTPException
from PIL import Image
import config

ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
AI_UNAVAILABLE = "AI đang bận hoặc chưa sẵn sàng. Vui lòng thử lại sau."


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

    try:
        r = requests.post(
            ENDPOINT.format(model=model),
            headers={"x-goog-api-key": config.GEMINI_API_KEY},
            json=payload,
            timeout=(5, timeout),
        )
        if r.status_code != 200:
            raise GeminiError(f"Gemini HTTP {r.status_code}")
        text = _first_text(r.json())
    except requests.RequestException as exc:
        raise GeminiError(f"Không gọi được Gemini: {type(exc).__name__}") from exc
    if not text:
        raise GeminiError("Gemini trả về rỗng")
    return text


def parse_json_loose(text: str):
    """Parse JSON, chấp nhận cả trường hợp bị bọc trong ```json ... ```."""
    if not text:
        return None
    cleaned = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", text.strip(), flags=re.I)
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
                "confidence": min(1.0, max(0.0, float(obj["confidence"]))),
                "reason": str(obj.get("reason") or "")[:200],
            }
    except GeminiError as e:
        if config.LOG_GEMINI:
            print(f"[Gemini] classify failed: {e}")
    except (KeyError, TypeError, ValueError, OverflowError):
        pass
    return None


# ---------------------------------------------------------------------------
# Giới hạn lượt gọi theo giờ
# ---------------------------------------------------------------------------
# Mỗi tiến trình giữ một bộ đếm. Dùng hạn mức nhà cung cấp cho tổng chi phí
# khi triển khai nhiều worker hoặc nhiều máy chủ.
_calls: Dict[str, Deque[float]] = {}
_total_calls: Deque[float] = deque()
_verify_calls: Deque[float] = deque()
_rate_lock = Lock()


def _take(q: Deque[float], limit: int) -> bool:
    """Cửa sổ trượt 1 giờ: còn lượt thì ghi nhận và trả True."""
    now = time.monotonic()
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(now)
    return True


def verify_budget_ok() -> bool:
    with _rate_lock:
        return _take(_verify_calls, config.GEMINI_VERIFY_PER_HOUR)


def _rate_limit(uid: str):
    with _rate_lock:
        for key, calls in list(_calls.items()):
            if time.monotonic() - calls[-1] > 3600:
                del _calls[key]
        calls = _calls.get(uid, deque())
        if not _take(calls, config.AI_CALLS_PER_HOUR):
            raise HTTPException(429, "Bạn dùng AI hơi nhiều, vui lòng thử lại sau.")
        if not _take(_total_calls, config.AI_TOTAL_PER_HOUR):
            calls.pop()
            if not calls:
                _calls.pop(uid, None)
            raise HTTPException(429, "AI đã hết lượt xử lý trong giờ này. Vui lòng thử lại sau.")
        _calls[uid] = calls
