"""VAI (Viettel AI) – mô hình tiếng Việt, API theo chuẩn OpenAI. Dùng để soạn giáo án.

Key chỉ nằm ở server (biến môi trường VAI_API_KEY), trình duyệt không bao giờ thấy.
"""
import requests

import config


class VaiError(Exception):
    pass


def enabled() -> bool:
    return bool(config.VAI_API_KEY)


def chat(prompt: str, system: str = "", max_tokens: int = 9000, timeout: int = 150, temperature: float = 0.0,
         json_mode: bool = False) -> str:
    """Gửi 1 lượt hỏi, trả về nội dung trả lời (đã bỏ phần suy nghĩ của model)."""
    if not enabled():
        raise VaiError("Chưa cấu hình VAI_API_KEY trên server.")
    messages = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    try:
        r = requests.post(
            config.VAI_BASE_URL.rstrip("/") + "/chat/completions",
            headers={"Authorization": f"Bearer {config.VAI_API_KEY}"},
            json={"model": config.VAI_MODEL, "messages": messages, "max_tokens": max_tokens, "temperature": temperature,
                  # không ép JSON thì VAI hay viết JSON lỗi (nháy đơn, nháy cong, \" thừa)
                  **({"response_format": {"type": "json_object"}} if json_mode else {})},
            timeout=(5, timeout),
        )
    except requests.RequestException as e:
        raise VaiError(f"Không gọi được VAI: {type(e).__name__}") from e
    if r.status_code != 200:
        raise VaiError(f"VAI trả lỗi {r.status_code}")
    try:
        choice = r.json()["choices"][0]
        text = (choice["message"].get("content") or "").strip()
    except (ValueError, KeyError, IndexError, TypeError, AttributeError) as e:
        raise VaiError("VAI trả về sai định dạng") from e
    if not text:
        raise VaiError("VAI trả về rỗng" + (" (hết độ dài)" if choice.get("finish_reason") == "length" else ""))
    return text
