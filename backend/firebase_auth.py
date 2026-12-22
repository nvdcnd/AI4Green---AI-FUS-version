"""
Kết nối Firebase Admin SDK, truy xuất Firestore cơ bản và xác thực người dùng.

Frontend gửi header:  Authorization: Bearer <Firebase ID token>
Backend kiểm tra token bằng Admin SDK → biết chắc uid là ai, không giả mạo được.
"""
import json
from dataclasses import dataclass
from functools import lru_cache
from typing import Optional

from fastapi import Header, HTTPException

import config


@lru_cache(maxsize=1)
def _app():
    import firebase_admin
    from firebase_admin import credentials

    if config.FIREBASE_SERVICE_ACCOUNT_JSON:
        cred = credentials.Certificate(json.loads(config.FIREBASE_SERVICE_ACCOUNT_JSON))
    else:
        cred = credentials.ApplicationDefault()  # đọc GOOGLE_APPLICATION_CREDENTIALS
    return firebase_admin.initialize_app(cred, {"projectId": config.FIREBASE_PROJECT_ID})


def get_db():
    """Firestore client (khởi tạo lười, chỉ khi có request cần dùng)."""
    from firebase_admin import firestore

    return firestore.client(_app())


def get_doc(collection: str, doc_id: str) -> Optional[dict]:
    snap = get_db().collection(collection).document(doc_id).get()
    return snap.to_dict() if snap.exists else None


@dataclass
class CurrentUser:
    uid: str
    email: Optional[str] = None
    name: Optional[str] = None
    picture: Optional[str] = None


def profile_defaults(user: CurrentUser) -> dict:
    """Field hồ sơ cơ bản khi tạo user lần đầu từ backend."""
    from firebase_admin import firestore

    return {
        "displayName": user.name or "Người dùng",
        "photoURL": user.picture or "",
        "email": user.email or "",
        "completedProjects": [],
        "createdAt": firestore.SERVER_TIMESTAMP,
    }


def verify_token(id_token: str) -> CurrentUser:
    from firebase_admin import auth

    decoded = auth.verify_id_token(id_token, app=_app())
    return CurrentUser(
        uid=decoded["uid"],
        email=decoded.get("email"),
        name=decoded.get("name"),
        picture=decoded.get("picture"),
    )


class FirebaseNotConfigured(RuntimeError):
    """Server thiếu / sai file service account Firebase Admin."""


def _check_admin_credentials():
    try:
        _app().credential.get_credential()
    except Exception as e:
        raise FirebaseNotConfigured(str(e)) from e


def require_user(authorization: Optional[str] = Header(default=None)) -> CurrentUser:
    """FastAPI dependency: bắt buộc đăng nhập."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Bạn cần đăng nhập.")
    try:
        _check_admin_credentials()
    except FirebaseNotConfigured as e:
        print(f"[firebase] Chua cau hinh service account: {e}")
        raise HTTPException(
            status_code=503,
            detail="Máy chủ chưa cấu hình Firebase Admin: thiếu hoặc sai file backend/serviceAccount.json.",
        )
    try:
        return verify_token(authorization.split(" ", 1)[1].strip())
    except Exception as e:
        msg = str(e)
        print(f"[firebase] Token bi tu choi: {msg[:200]}")
        if "audience" in msg or "aud" in msg:
            raise HTTPException(
                status_code=401,
                detail=f"Website và máy chủ đang dùng 2 project Firebase khác nhau (máy chủ: {config.FIREBASE_PROJECT_ID}).",
            )
        raise HTTPException(status_code=401, detail="Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.")


def optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[CurrentUser]:
    """Như require_user nhưng khách (hoặc token lỗi) → None thay vì báo lỗi."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    try:
        _check_admin_credentials()
        return verify_token(authorization.split(" ", 1)[1].strip())
    except Exception:
        return None


