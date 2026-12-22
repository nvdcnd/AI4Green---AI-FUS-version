"""Giải mã ảnh theo giới hạn đầu vào chung cho các API."""
import base64
import binascii
from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

MIME_BY_FORMAT = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
MAX_PIXELS = 20_000_000


def read_image(raw: bytes, mime: str | None = None, *, max_side: int) -> Image.Image:
    try:
        with Image.open(BytesIO(raw), formats=list(MIME_BY_FORMAT)) as image:
            if mime is not None and mime != MIME_BY_FORMAT[image.format]:
                raise HTTPException(400, "Định dạng ảnh không khớp với tệp.")
            if image.width * image.height > MAX_PIXELS:
                raise HTTPException(400, "Độ phân giải ảnh quá lớn.")
            image = ImageOps.exif_transpose(image)
            image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
            return image.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(400, "Không đọc được ảnh JPEG, PNG hoặc WebP.") from exc


def read_base64_image(data: str, *, max_side: int) -> Image.Image:
    mime = None
    if data.startswith("data:"):
        prefix, _, data = data.partition(",")
        mime = prefix.removeprefix("data:").removesuffix(";base64")
        if prefix != f"data:{mime};base64" or mime not in MIME_BY_FORMAT.values():
            raise HTTPException(400, "Định dạng ảnh không được hỗ trợ.")
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(400, "Dữ liệu ảnh không hợp lệ.") from exc
    return read_image(raw, mime, max_side=max_side)
