"""
AI 4 Green — Backend FastAPI (file khởi chạy chính duy nhất).

Chạy local:   uvicorn app:app --reload --port 8000
Tài liệu API: http://localhost:8000/docs

Mỗi file là một tính năng:
  - app.py            : Khởi tạo FastAPI, CORS, gắn các nhóm API
  - config.py         : Biến môi trường (.env)
  - firebase_auth.py  : Kết nối Firebase Admin & xác thực đăng nhập
  - gemini_ai.py      : Client Gemini & API /api/ai/generate
  - vai.py            : Client VAI (Viettel AI)
  - detect.py         : Nhãn vật liệu, nhận diện YOLO + Gemini (/predict)
  - lesson_plan.py    : Soạn giáo án CV 5512 / 2345 (/api/ai/lesson)
  - idea_studio.py    : Biến ý tưởng thành dự án (/api/ai/idea)
  - economy.py        : Hồ sơ, thư viện, XP, Green Coin, cửa hàng (/api/me, /api/rewards, /api/shop)
  - classes.py        : Lớp học (/api/classes)
  - personality.py    : Trắc nghiệm 16 tính cách Greenie (/api/personality)
"""
import os
import traceback
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import classes
import config
import detect
import economy
import gemini_ai
import idea_studio
import lesson_plan
import personality


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.environ.get("SKIP_MODEL_WARMUP") != "1":
        detect.get_model()
    yield


app = FastAPI(title="AI 4 Green API", version="2.0", lifespan=lifespan)


@app.middleware("http")
async def catch_unhandled_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:  # noqa: BLE001
        print(f"[ERROR] {request.method} {request.url.path}: {exc!r}")
        traceback.print_exc()
        return JSONResponse({"detail": "Máy chủ gặp lỗi, bạn thử lại sau giây lát nhé."}, status_code=500)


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
app.include_router(gemini_ai.router)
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
