"""
AI 4 Green — Backend FastAPI (file khởi chạy chính duy nhất).

Chạy local:   uvicorn app:app --reload --port 8000
Tài liệu API: http://localhost:8000/docs

Mỗi file là một tính năng:
  - app.py            : Khởi tạo FastAPI, CORS, gắn các nhóm API
  - config.py         : Biến môi trường (.env)
  - firebase_auth.py  : Kết nối Firebase Admin & xác thực đăng nhập
  - gemini_ai.py      : Client Gemini & hạn mức AI
  - vai.py            : Client VAI (Viettel AI)
  - detect.py         : Nhãn vật liệu, nhận diện YOLO + Gemini (/predict)
  - lesson_plan.py    : Soạn giáo án CV 5512 / 2345 (/api/ai/lesson)
  - idea_studio.py    : Biến ý tưởng thành dự án (/api/ai/idea)
  - economy.py        : Hồ sơ, thư viện, XP, Green Coin, cửa hàng (/api/me, /api/rewards, /api/shop)
  - classes.py        : Lớp học (/api/classes)
  - personality.py    : Trắc nghiệm 16 tính cách Greenie (/api/personality)
"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import classes
import config
import detect
import economy
import gemini_ai
import idea_studio
import learning_tools
import lesson_plan
import personality

logger = logging.getLogger(__name__)


class RequestSizeLimit:
    """Giới hạn kích thước trước khi FastAPI đọc và phân tích toàn bộ body."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH"}:
            await self.app(scope, receive, send)
            return
        path = scope["path"].rstrip("/")
        if path == "/predict":
            limit = int(config.MAX_UPLOAD_MB * 1024 * 1024) + 65_536
        elif path in ("/api/ai/grade", "/api/ai/idea"):
            limit = 3_020_000
        else:
            limit = 32_768
        detail = "Dữ liệu gửi lên quá lớn."
        declared = dict(scope["headers"]).get(b"content-length", b"").lstrip(b"0") or b"0"
        if declared.isdigit() and (len(declared) > 10 or int(declared) > limit):
            await JSONResponse({"detail": detail}, status_code=413)(scope, receive, send)
            return

        buffer = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(buffer) + len(chunk) > limit:
                await JSONResponse({"detail": detail}, status_code=413)(scope, receive, send)
                return
            buffer.extend(chunk)
            if not message.get("more_body"):
                break

        async def replay_body():
            nonlocal buffer
            if buffer is None:
                return await receive()
            body = bytes(buffer)
            buffer = None
            return {"type": "http.request", "body": body, "more_body": False}

        await self.app(scope, replay_body, send)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.environ.get("SKIP_MODEL_WARMUP") != "1":
        detect.get_model()
    yield


app = FastAPI(title="AI 4 Green API", version="2.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request, error):
    fields = [{"loc": issue["loc"], "msg": issue["msg"], "type": issue["type"]}
              for issue in error.errors()]
    return JSONResponse({"detail": fields}, status_code=422)


@app.middleware("http")
async def catch_unhandled_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Lỗi khi xử lý %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Máy chủ gặp lỗi, bạn thử lại sau giây lát nhé."}, status_code=500)


app.add_middleware(RequestSizeLimit)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_origin_regex=config.ALLOWED_ORIGIN_REGEX,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "ngrok-skip-browser-warning"],
)

app.include_router(detect.router)
app.include_router(economy.rewards_router)
app.include_router(economy.shop_router)
app.include_router(learning_tools.router)
app.include_router(personality.router)
app.include_router(lesson_plan.router)
app.include_router(idea_studio.router)
app.include_router(classes.router)


@app.get("/")
def root():
    return {
        "status": "running",
        "display_labels": detect.DISPLAY_LABELS_VI,
        "gemini_enabled": gemini_ai.enabled(),
        "gemini_verify_model": config.GEMINI_VERIFY_MODEL,
        "gemini_lesson_model": config.GEMINI_LESSON_MODEL,
    }


@app.get("/health")
def health():
    return {"status": "running"}
