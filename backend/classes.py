"""
Lớp học: tạo lớp → mã 6 ký tự cho học sinh nhập → theo dõi tiến độ dự án. API: /api/classes/*
"""
import random
import string
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from firebase_auth import CurrentUser, get_db, get_doc, require_user

MAX_CLASSES = 10
MAX_MEMBERS = 60

router = APIRouter(prefix="/api/classes", tags=["classes"])


def new_code() -> str:
    return "".join(random.choices(string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789", k=6))


class ClassBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class JoinBody(BaseModel):
    code: str = Field(min_length=6, max_length=6)


def _owned(class_id: str, user: CurrentUser) -> dict:
    snap = get_db().collection("classes").document(class_id).get()
    c = snap.to_dict() if snap.exists else None
    if not c or c.get("owner") != user.uid:
        raise HTTPException(404, "Không tìm thấy lớp.")
    return c


def _progress(uids: List[str]) -> List[dict]:
    db = get_db()
    out = []
    for uid in uids:  # tối đa MAX_MEMBERS người mỗi lớp nên đọc từng người là đủ
        d = db.collection("users").document(uid).get().to_dict() or {}
        out.append({"uid": uid, "name": d.get("displayName") or "Học sinh", "xp": int(d.get("xp") or 0),
                    "projects": len(d.get("completedProjects") or [])})
    return sorted(out, key=lambda m: -m["xp"])


@router.get("")
def api_classes(user: CurrentUser = Depends(require_user)):
    """Lớp em quản lý + lớp em đã tham gia."""
    db = get_db()
    me = get_doc("users", user.uid) or {}
    owned = []
    for snap in db.collection("classes").where("owner", "==", user.uid).stream():
        c = snap.to_dict()
        owned.append({"id": snap.id, "name": c["name"], "code": c["code"], "members": _progress(c.get("members") or [])})
    joined = []
    for cid in me.get("classes") or []:
        s = db.collection("classes").document(cid).get()
        if s.exists:
            joined.append({"id": cid, "name": s.to_dict().get("name"), "owner_name": s.to_dict().get("owner_name")})
    return {"owned": owned, "joined": joined}


@router.post("")
def api_create_class(body: ClassBody, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    me = get_doc("users", user.uid) or {}
    db = get_db()
    if len(list(db.collection("classes").where("owner", "==", user.uid).stream())) >= MAX_CLASSES:
        raise HTTPException(400, f"Mỗi tài khoản tạo tối đa {MAX_CLASSES} lớp.")
    code = new_code()
    while list(db.collection("classes").where("code", "==", code).limit(1).stream()):
        code = new_code()
    ref = db.collection("classes").document()
    ref.set({"owner": user.uid, "owner_name": me.get("displayName") or user.name or "", "name": body.name.strip(),
             "code": code, "members": [], "created_at": firestore.SERVER_TIMESTAMP})
    return {"id": ref.id, "name": body.name.strip(), "code": code, "members": []}


@router.post("/join")
def api_join_class(body: JoinBody, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    db = get_db()
    found = list(db.collection("classes").where("code", "==", body.code.upper()).limit(1).stream())
    if not found:
        raise HTTPException(404, "Mã lớp không đúng. Em hỏi lại thầy cô nhé!")
    snap = found[0]
    c = snap.to_dict()
    if c.get("owner") == user.uid:
        raise HTTPException(400, "Đây là lớp của em rồi.")
    if user.uid not in (c.get("members") or []) and len(c.get("members") or []) >= MAX_MEMBERS:
        raise HTTPException(400, "Lớp đã đủ chỗ.")
    snap.reference.update({"members": firestore.ArrayUnion([user.uid])})
    db.collection("users").document(user.uid).set({"classes": firestore.ArrayUnion([snap.id])}, merge=True)
    return {"id": snap.id, "name": c["name"], "owner_name": c.get("owner_name")}


@router.delete("/{class_id}/members/{uid}")
def api_remove_member(class_id: str, uid: str, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    _owned(class_id, user)
    db = get_db()
    db.collection("classes").document(class_id).update({"members": firestore.ArrayRemove([uid])})
    db.collection("users").document(uid).set({"classes": firestore.ArrayRemove([class_id])}, merge=True)
    return {"ok": True}


@router.delete("/{class_id}")
def api_delete_class(class_id: str, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    c = _owned(class_id, user)
    db = get_db()
    for uid in c.get("members") or []:
        db.collection("users").document(uid).set({"classes": firestore.ArrayRemove([class_id])}, merge=True)
    db.collection("classes").document(class_id).delete()
    return {"ok": True}
