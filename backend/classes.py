"""
Lớp học: tạo lớp → mã 6 ký tự cho học sinh nhập → theo dõi tiến độ dự án. API: /api/classes/*
"""
import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from google.cloud.firestore_v1.base_query import FieldFilter

from firebase_auth import CurrentUser, get_db, get_doc, profile_defaults, require_user, require_verified_user

MAX_CLASSES = 10
MAX_MEMBERS = 60

router = APIRouter(prefix="/api/classes", tags=["classes"])


def new_code() -> str:
    return "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))


class ClassBody(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=60)


class JoinBody(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    code: str = Field(pattern=r"^[a-zA-Z2-9]{6}$")


def _owned(snap, user: CurrentUser) -> dict:
    c = snap.to_dict()
    if not c or c.get("owner") != user.uid:
        raise HTTPException(404, "Không tìm thấy lớp.")
    return c


def _progress(uids: list[str], profiles: dict) -> list[dict]:
    out = []
    for uid in uids:
        d = profiles.get(uid, {})
        out.append({"uid": uid, "name": d.get("displayName") or "Học sinh", "xp": int(d.get("xp") or 0),
                    "projects": len(d.get("completedProjects") or [])})
    return sorted(out, key=lambda m: -m["xp"])


@router.get("")
def api_classes(user: CurrentUser = Depends(require_user)):
    """Lớp em quản lý + lớp em đã tham gia."""
    db = get_db()
    me = get_doc("users", user.uid) or {}
    owned = []
    owned_classes = [(snap.id, snap.to_dict()) for snap in
                     db.collection("classes").where(filter=FieldFilter("owner", "==", user.uid)).stream()]
    member_ids = {uid for _, c in owned_classes for uid in (c.get("members") or [])}
    profiles = {s.id: s.to_dict() for s in db.get_all([db.collection("users").document(uid) for uid in member_ids])
                if s.exists} if member_ids else {}
    for cid, c in owned_classes:
        owned.append({"id": cid, "name": c["name"], "code": c["code"],
                      "members": _progress(c.get("members") or [], profiles)})
    joined = []
    joined_refs = [db.collection("classes").document(cid) for cid in (me.get("classes") or [])]
    if joined_refs:
        for snap in db.get_all(joined_refs):
            c = snap.to_dict()
            if c and user.uid in (c.get("members") or []):
                joined.append({"id": snap.id, "name": c["name"], "owner_name": c.get("owner_name")})
    return {"owned": owned, "joined": joined}


@router.post("")
def api_create_class(body: ClassBody, user: CurrentUser = Depends(require_verified_user)):
    from firebase_admin import firestore

    db = get_db()
    classes = db.collection("classes")
    owner_ref = db.collection("users").document(user.uid)
    ref = classes.document()

    @firestore.transactional
    def create(txn, code):
        owner = owner_ref.get(transaction=txn).to_dict()
        owned = classes.where(filter=FieldFilter("owner", "==", user.uid)).limit(MAX_CLASSES)
        if len(list(owned.stream(transaction=txn))) >= MAX_CLASSES:
            raise HTTPException(400, f"Mỗi tài khoản tạo tối đa {MAX_CLASSES} lớp.")
        code_ref = db.collection("class_codes").document(code)
        legacy = classes.where(filter=FieldFilter("code", "==", code)).limit(1)
        if code_ref.get(transaction=txn).exists or next(iter(legacy.stream(transaction=txn)), None):
            return False
        txn.set(owner_ref, {"lastClassCreatedAt": firestore.SERVER_TIMESTAMP}
                | (profile_defaults(user) if owner is None else {}), merge=True)
        txn.set(code_ref, {"class_id": ref.id})
        txn.set(ref, {"owner": user.uid, "owner_name": (owner or {}).get("displayName") or user.name or "",
                      "name": body.name, "code": code, "members": [], "created_at": firestore.SERVER_TIMESTAMP})
        return True

    for _ in range(8):
        code = new_code()
        if create(db.transaction(), code):
            return {"id": ref.id, "name": body.name, "code": code, "members": []}
    raise HTTPException(503, "Chưa tạo được mã lớp. Vui lòng thử lại.")


@router.post("/join")
def api_join_class(body: JoinBody, user: CurrentUser = Depends(require_verified_user)):
    from firebase_admin import firestore

    db = get_db()
    code = body.code.upper()
    found = list(db.collection("classes").where(filter=FieldFilter("code", "==", code)).limit(1).stream())
    if not found:
        raise HTTPException(404, "Mã lớp không đúng. Em hỏi lại thầy cô nhé!")
    ref = found[0].reference

    @firestore.transactional
    def join(txn):
        c = ref.get(transaction=txn).to_dict()
        if not c or c["code"] != code:
            raise HTTPException(404, "Không tìm thấy lớp.")
        if c["owner"] == user.uid:
            raise HTTPException(400, "Đây là lớp của em rồi.")
        members = c.get("members") or []
        if user.uid not in members and len(members) >= MAX_MEMBERS:
            raise HTTPException(400, "Lớp đã đủ chỗ.")
        user_ref = db.collection("users").document(user.uid)
        defaults = {} if user_ref.get(transaction=txn).exists else profile_defaults(user)
        txn.update(ref, {"members": firestore.ArrayUnion([user.uid])})
        txn.set(user_ref, {**defaults, "classes": firestore.ArrayUnion([ref.id])}, merge=True)
        return {"id": ref.id, "name": c["name"], "owner_name": c.get("owner_name")}

    return join(db.transaction())


@router.delete("/{class_id}/members/{uid}")
def api_remove_member(class_id: str, uid: str, user: CurrentUser = Depends(require_user)):
    return remove_membership(class_id, uid, user, owner_only=True)


@router.delete("/{class_id}/membership")
def api_leave_class(class_id: str, user: CurrentUser = Depends(require_user)):
    return remove_membership(class_id, user.uid, user, owner_only=False)


def remove_membership(class_id, uid, user, *, owner_only):
    from firebase_admin import firestore

    db = get_db()
    ref = db.collection("classes").document(class_id)

    @firestore.transactional
    def remove(txn):
        snap = ref.get(transaction=txn)
        if owner_only:
            _owned(snap, user)
        if snap.exists:
            txn.update(ref, {"members": firestore.ArrayRemove([uid])})
        user_ref = db.collection("users").document(uid)
        txn.set(user_ref, {"classes": firestore.ArrayRemove([class_id])}, merge=True)

    remove(db.transaction())
    return {"ok": True}


@router.delete("/{class_id}")
def api_delete_class(class_id: str, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    db = get_db()
    ref = db.collection("classes").document(class_id)

    @firestore.transactional
    def delete(txn):
        c = _owned(ref.get(transaction=txn), user)
        for uid in c.get("members") or []:
            txn.set(db.collection("users").document(uid), {"classes": firestore.ArrayRemove([class_id])}, merge=True)
        txn.delete(db.collection("class_codes").document(c["code"]))
        txn.delete(ref)

    delete(db.transaction())
    return {"ok": True}
