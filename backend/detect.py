"""
Nhận diện vật liệu tái chế:
  1) Danh mục nhãn vật liệu (tiếng Việt, icon, màu sắc)
  2) Pipeline YOLO phát hiện → (tuỳ chọn) Gemini kiểm tra lại box chưa chắc
  3) API /predict (khách 5 lượt/ngày, đã đăng nhập không giới hạn)
"""
import asyncio
import base64
import io
from collections import Counter
from functools import lru_cache
from threading import Lock
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from PIL import Image, ImageDraw, ImageFont
from starlette.concurrency import run_in_threadpool

import config
import gemini_ai
from economy import today_str
from firebase_auth import CurrentUser, optional_user
from image_input import MIME_BY_FORMAT, read_image

# ---------------------------------------------------------------------------
# 1) DANH MỤC NHÃN VẬT LIỆU
# ---------------------------------------------------------------------------
CORE_LABELS_VI = {
    "plastic_bottle": "Chai nhựa",
    "plastic_bottle_cap": "Nắp chai nhựa",
    "paper_cup": "Cốc giấy",
    "tongue_depressor": "Que đè lưỡi",
    "cardboard": "Bìa cứng",
    "straw": "Ống hút",
}

EXTENDED_LABELS_VI = {
    "aluminum_can": "Lon nhôm",
    "steel_can": "Lon thép",
    "glass_bottle": "Chai thủy tinh",
    "glass_jar": "Hũ thủy tinh",
    "tetra_pak": "Hộp giấy Tetra Pak",
    "plastic_cup": "Ly nhựa",
    "foam_cup": "Cốc xốp",
    "plastic_bag": "Túi nilon",
    "zipper_bag": "Túi zipper",
    "snack_wrapper": "Vỏ bánh hoặc snack",
    "noodle_wrapper": "Vỏ mì gói",
    "cling_film": "Màng bọc thực phẩm",
    "aluminum_foil": "Giấy bạc nhôm",
    "paper_bag": "Túi giấy",
    "paper_plate": "Đĩa giấy",
    "plastic_container_pp": "Hộp nhựa PP",
    "plastic_container_pet": "Hộp nhựa PET",
    "detergent_bottle": "Chai nước rửa chén",
    "shampoo_bottle": "Chai dầu gội",
    "yogurt_cup": "Cốc sữa chua",
    "stirring_stick_wood": "Que khuấy gỗ",
    "paper_straw": "Ống hút giấy",
    "plastic_straw": "Ống hút nhựa",
    "battery": "Pin",
    "light_bulb": "Bóng đèn",
}

OTHER_LABEL = "other"
DISPLAY_LABELS_VI = {**CORE_LABELS_VI, **EXTENDED_LABELS_VI, OTHER_LABEL: "Vật liệu khác"}
CLASSIFIABLE_LABELS = sorted(DISPLAY_LABELS_VI)
HAZARDOUS_LABELS = {"battery", "light_bulb", "glass_bottle", "glass_jar"}
_model_lock = Lock()

_GREEN, _PAPER, _METAL, _GLASS, _WOOD, _SOFT = "#4CAF50", "#D4A017", "#9E9E9E", "#00BCD4", "#8D6E63", "#FF9800"

LABEL_STYLE = {
    "plastic_bottle": ("🧴", _GREEN), "plastic_bottle_cap": ("🔘", _GREEN), "plastic_cup": ("🥤", _GREEN),
    "plastic_container_pp": ("🧊", _GREEN), "plastic_container_pet": ("🧊", _GREEN),
    "plastic_bag": ("🛍️", _GREEN), "zipper_bag": ("🛍️", _GREEN), "plastic_straw": ("🥢", _GREEN),
    "straw": ("🥢", _GREEN), "foam_cup": ("🥛", _GREEN), "shampoo_bottle": ("🧴", _GREEN),
    "detergent_bottle": ("🧴", _GREEN),
    "cardboard": ("📦", _PAPER), "paper_cup": ("☕", _PAPER), "paper_bag": ("🛍️", _PAPER),
    "paper_plate": ("🍽️", _PAPER), "tetra_pak": ("🥫", _PAPER), "paper_straw": ("🥢", _PAPER),
    "aluminum_can": ("🥫", _METAL), "steel_can": ("🥫", _METAL), "aluminum_foil": ("📄", _METAL),
    "glass_bottle": ("🍾", _GLASS), "glass_jar": ("🫙", _GLASS),
    "tongue_depressor": ("🥢", _WOOD), "stirring_stick_wood": ("🥢", _WOOD),
    "snack_wrapper": ("🍪", _SOFT), "noodle_wrapper": ("🍜", _SOFT), "cling_film": ("🎞️", _SOFT),
    "yogurt_cup": ("🥣", _SOFT),
    "battery": ("🔋", "#607D8B"), "light_bulb": ("💡", "#FFD600"),
    OTHER_LABEL: ("❔", "#999999"),
}


def label_meta(label: str) -> dict:
    icon, color = LABEL_STYLE.get(label, ("", "#999999"))
    return {"label_vi": DISPLAY_LABELS_VI.get(label, label), "icon": icon, "color": color}


# ---------------------------------------------------------------------------
# 2) XỬ LÝ YOLO + GEMINI
# ---------------------------------------------------------------------------
@lru_cache(maxsize=1)
def get_model():
    from ultralytics import YOLO

    return YOLO(config.MODEL_PATH)


@lru_cache(maxsize=1)
def _font():
    for name in ("arial.ttf", "DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, 16)
        except OSError:
            continue
    return ImageFont.load_default()


def resize_max_side(img: Image.Image, max_side: int = config.MAX_SIDE) -> Image.Image:
    w, h = img.size
    if max(w, h) <= max_side:
        return img
    scale = max_side / float(max(w, h))
    return img.resize((int(w * scale), int(h * scale)), Image.LANCZOS)


def to_data_url(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=88, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def crop_box(img: Image.Image, xyxy, pad: int = 12) -> Image.Image:
    x1, y1, x2, y2 = [int(v) for v in xyxy]
    w, h = img.size
    return img.crop((max(0, x1 - pad), max(0, y1 - pad), min(w, x2 + pad), min(h, y2 + pad)))


def decide_label(yolo_label: str, yolo_conf: float, gem: Optional[dict]) -> dict:
    known = yolo_label in DISPLAY_LABELS_VI
    if gem:
        if gem["label"] == yolo_label:
            return {
                "final_label": yolo_label,
                "final_conf": max(yolo_conf, gem["confidence"]),
                "source": "yolo+gemini",
                "reason": gem.get("reason", ""),
            }
        return {
            "final_label": gem["label"],
            "final_conf": gem["confidence"],
            "source": "gemini",
            "reason": gem.get("reason", ""),
        }
    return {
        "final_label": yolo_label if known else OTHER_LABEL,
        "final_conf": yolo_conf,
        "source": "yolo",
        "reason": "",
    }


def draw_detections(img: Image.Image, dets: List[dict]) -> Image.Image:
    canvas = img.convert("RGB").copy()
    draw = ImageDraw.Draw(canvas)
    font = _font()
    for d in dets:
        x1, y1, x2, y2 = [int(v) for v in d["box"]]
        draw.rectangle([x1, y1, x2, y2], outline=d["color"], width=3)
        text = f"{d['label_vi']} {d['final_conf']:.0%}"
        tb = draw.textbbox((x1, y1), text, font=font)
        ty = max(0, y1 - (tb[3] - tb[1]) - 6)
        draw.rectangle([x1, ty, x1 + (tb[2] - tb[0]) + 8, ty + (tb[3] - tb[1]) + 6], fill=d["color"])
        draw.text((x1 + 4, ty + 2), text, fill="white", font=font)
    return canvas


async def detect_image(img: Image.Image) -> dict:
    img = resize_max_side(img)
    loop = asyncio.get_running_loop()

    def _yolo():
        with _model_lock:
            r = get_model().predict(source=img.convert("RGB"), conf=config.PRED_CONF, verbose=False, save=False)[0]
            return r.boxes, r.names

    boxes, names = await loop.run_in_executor(None, _yolo)
    if boxes is None or len(boxes) == 0:
        return {"items": [], "detections": [], "image": to_data_url(img), "hazards": [],
                "detail": "Không phát hiện vật thể."}

    xyxy = boxes.xyxy.cpu().numpy()
    confs = boxes.conf.cpu().numpy()
    clss = boxes.cls.cpu().numpy()

    dets, tasks, gemini_calls = [], [], 0
    for b, cf, c in zip(xyxy, confs, clss):
        yolo_label = names.get(int(c), str(int(c)))
        need_check = (
            gemini_ai.enabled()
            and gemini_calls < config.MAX_GEMINI_CHECKS
            and (float(cf) < config.GEMINI_VERIFY_BELOW or yolo_label not in DISPLAY_LABELS_VI)
            and gemini_ai.verify_budget_ok()
        )
        if need_check:
            gemini_calls += 1
            tasks.append(loop.run_in_executor(None, gemini_ai.classify_crop, crop_box(img, b), CLASSIFIABLE_LABELS))
        else:
            tasks.append(asyncio.sleep(0, result=None))
        dets.append({"box": [float(v) for v in b], "yolo_label": yolo_label, "yolo_conf": float(cf)})

    for d, gem in zip(dets, await asyncio.gather(*tasks)):
        d.update(decide_label(d["yolo_label"], d["yolo_conf"], gem))
        d["gemini_used"] = gem is not None
        if gem:
            d["gemini_label"], d["gemini_conf"] = gem["label"], gem["confidence"]
        d.update(label_meta(d["final_label"]))

    counts = Counter(d["final_label"] for d in dets)
    items = sorted(
        ({"name": k, "label": DISPLAY_LABELS_VI.get(k, k), "quantity": v} for k, v in counts.items()),
        key=lambda x: x["label"],
    )
    return {
        "items": items,
        "detections": dets,
        "image": to_data_url(draw_detections(img, dets)),
        "hazards": sorted({d[key] for d in dets for key in ("final_label", "yolo_label")
                           if d[key] in HAZARDOUS_LABELS}),
    }


# ---------------------------------------------------------------------------
# 3) ENDPOINTS HTTP
# ---------------------------------------------------------------------------
router = APIRouter(tags=["detect"])
GUEST_SCANS_PER_DAY = 5
MAX_GUEST_IPS = 50_000
_guest_scans: Dict[str, int] = {}
_guest_day = ""


def take_scan(user: Optional[CurrentUser], ip: str) -> Optional[int]:
    """Trừ 1 lượt quét. Trả số lượt còn lại hôm nay, None = không giới hạn. Hết lượt → 429."""
    if user:
        return None
    global _guest_day
    today = today_str()
    if today != _guest_day:
        _guest_scans.clear()
        _guest_day = today
    count = _guest_scans.get(ip, 0)
    if count == 0 and len(_guest_scans) >= MAX_GUEST_IPS:
        raise HTTPException(429, "Đã hết lượt quét dành cho khách hôm nay. Em hãy đăng nhập nhé!")
    if count >= GUEST_SCANS_PER_DAY:
        raise HTTPException(429, f"Hôm nay em đã dùng hết {GUEST_SCANS_PER_DAY} lượt quét miễn phí. "
                                 "Đăng nhập để quét không giới hạn nhé!")
    _guest_scans[ip] = count + 1
    return GUEST_SCANS_PER_DAY - count - 1


@router.post("/predict")
@router.post("/predict/")
async def predict(request: Request, file: UploadFile = File(...), user: Optional[CurrentUser] = Depends(optional_user)):
    if file.content_type not in MIME_BY_FORMAT.values():
        raise HTTPException(status_code=400, detail="Chỉ chấp nhận ảnh JPEG/PNG/WEBP.")
    raw = await file.read(int(config.MAX_UPLOAD_MB * 1024 * 1024) + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="File rỗng.")
    if len(raw) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Ảnh quá lớn (tối đa {config.MAX_UPLOAD_MB:g} MB).")
    img = await run_in_threadpool(read_image, raw, file.content_type, max_side=config.MAX_SIDE)
    # Máy chủ ASGI xác thực reverse proxy trước khi cập nhật request.client.
    ip = request.client.host if request.client else "unknown"
    left = take_scan(user, ip)  # trừ lượt sau khi ảnh hợp lệ: ảnh lỗi không mất lượt
    return {**await detect_image(img), "scans_left": left}
