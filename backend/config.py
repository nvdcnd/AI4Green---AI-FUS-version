"""
Cấu hình đọc từ biến môi trường (hoặc file .env khi chạy local).
Không bao giờ ghi key thật vào code: xem .env.example.
"""
import os
from pathlib import Path

import urllib3.util.connection

# Mạng có IPv6 "treo" (không từ chối mà im lặng) làm mỗi lần gọi Gemini/VAI chờ hết timeout cho từng địa chỉ IPv6
# (đo được ~160 giây/lần quét). Chỉ dùng IPv4 cho requests: nhanh và ổn định ở mọi mạng Việt Nam hiện nay.
urllib3.util.connection.HAS_IPV6 = False

BASE_DIR = Path(__file__).resolve().parent

try:  # tự nạp file .env nếu có cài python-dotenv
    from dotenv import load_dotenv

    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass


def _get_bool(name: str, default: bool) -> bool:
    return os.environ.get(name, str(int(default))).strip().lower() in {"1", "true", "yes", "on"}


# --- YOLO ---
MODEL_PATH = os.environ.get("MODEL_PATH", str(BASE_DIR / "models" / "best.pt"))
if not Path(MODEL_PATH).exists() and (BASE_DIR / "best.pt").exists():
    MODEL_PATH = str(BASE_DIR / "best.pt")
MAX_SIDE = int(os.environ.get("MAX_SIDE", 1280))
PRED_CONF = float(os.environ.get("PRED_CONF", 0.30))
MAX_UPLOAD_MB = float(os.environ.get("MAX_UPLOAD_MB", 10))

# --- Gemini ---
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_VERIFY_MODEL = os.environ.get("GEMINI_VERIFY_MODEL", "gemini-2.5-flash")
GEMINI_LESSON_MODEL = os.environ.get("GEMINI_LESSON_MODEL", "gemini-3-flash-preview")
GEMINI_VERIFY_BELOW = float(os.environ.get("GEMINI_VERIFY_BELOW", 0.60))
MAX_GEMINI_CHECKS = int(os.environ.get("MAX_GEMINI_CHECKS", 8))
AI_CALLS_PER_HOUR = int(os.environ.get("AI_CALLS_PER_HOUR", 40))
# /predict không cần đăng nhập → giới hạn tổng số lần Gemini kiểm tra ảnh mỗi giờ (hết thì chỉ dùng YOLO)
GEMINI_VERIFY_PER_HOUR = int(os.environ.get("GEMINI_VERIFY_PER_HOUR", 400))
LOG_GEMINI = _get_bool("LOG_GEMINI", False)

# --- VAI (Viettel AI): soạn giáo án tiếng Việt; trống thì dùng Gemini ---
VAI_API_KEY = os.environ.get("VAI_API_KEY", "").strip()
VAI_BASE_URL = os.environ.get("VAI_BASE_URL", "https://viettelai.vn/model-as-a-service/v1").strip()
VAI_MODEL = os.environ.get("VAI_MODEL", "VAI-1.3").strip()

# --- Firebase Admin ---
FIREBASE_SERVICE_ACCOUNT_JSON = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
FIREBASE_PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "ai4green-final")

_gac = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
if _gac and not os.path.isabs(_gac):
    os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = str((BASE_DIR / _gac).resolve())

# --- Web & CORS ---
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
ALLOWED_ORIGIN_REGEX = os.environ.get(
    "ALLOWED_ORIGIN_REGEX",
    r"https://([a-z0-9-]+\.)?(ai4g|ai4greenn)\.pages\.dev|http://(localhost|127\.0\.0\.1)(:\d+)?",
)
TIMEZONE = os.environ.get("TIMEZONE", "Asia/Ho_Chi_Minh")
