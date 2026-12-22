"""
Kinh tế XP + Green Coin, cửa hàng mascot Greenie, giao dịch Firestore và API (/api/me, /api/rewards/*, /api/shop/*).

Muốn chỉnh số coin thưởng hoặc danh mục/giá đồ Greenie → sửa ngay mục 1 & 2 ở đầu file này.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import config
from firebase_auth import CurrentUser, get_db, get_doc, profile_defaults, require_user, require_verified_user

# ---------------------------------------------------------------------------
# 1) LUẬT THƯỞNG XP & GREEN COIN
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class RewardRule:
    xp: int
    coins: int
    daily_cap: Optional[int]
    label: str


REWARD_RULES: Dict[str, RewardRule] = {
    "welcome":           RewardRule(xp=0, coins=50, daily_cap=None, label="Quà chào mừng"),
    "daily_login":       RewardRule(xp=1, coins=2,  daily_cap=1,    label="Đăng nhập hằng ngày"),
    "project_completed": RewardRule(xp=3, coins=10, daily_cap=10,   label="Hoàn thành dự án tái chế"),
    "project_post":      RewardRule(xp=5, coins=8,  daily_cap=3,    label="Chia sẻ dự án tái chế"),
    "quick_post":        RewardRule(xp=5, coins=3,  daily_cap=5,    label="Đăng bài chia sẻ"),
    "lesson_saved":      RewardRule(xp=5, coins=5,  daily_cap=5,    label="Lưu giáo án"),
}


class RewardDenied(Exception):
    """Không được thưởng (đã nhận rồi / vượt giới hạn ngày)."""


def reward_updates(user: dict, action: str, today: str) -> dict:
    rule = REWARD_RULES[action]
    daily = user.get("dailyRewards") or {}
    counts = dict(daily.get("counts") or {}) if daily.get("date") == today else {}
    used = int(counts.get(action, 0))
    if rule.daily_cap is not None and used >= rule.daily_cap:
        raise RewardDenied(f"Hôm nay bạn đã nhận đủ thưởng cho mục “{rule.label}”.")
    counts[action] = used + 1
    return {
        "xp": int(user.get("xp") or 0) + rule.xp,
        "coins": int(user.get("coins") or 0) + rule.coins,
        "dailyRewards": {"date": today, "counts": counts},
    }


# ---------------------------------------------------------------------------
# 2) DANH MỤC CỬA HÀNG MASCOT
# ---------------------------------------------------------------------------
SLOTS = ("skin", "expression", "eyewear", "hat", "accessory")
DEFAULT_LOOK = {"skin": "classic", "expression": "happy", "eyewear": "round", "hat": "none", "accessory": "none"}


@dataclass(frozen=True)
class ShopItem:
    slot: str
    key: str
    name: str
    price: int
    rarity: str
    description: str = ""

    @property
    def id(self) -> str:
        return f"{self.slot}:{self.key}"


def _i(slot, key, name, price, rarity, desc=""):
    return ShopItem(slot, key, name, price, rarity, desc)


CATALOG: List[ShopItem] = [
    # --- Màu thân ---
    _i("skin", "classic", "Xanh lá cổ điển", 0, "free", "Màu gốc của Greenie"),
    _i("skin", "mint", "Bạc hà mát lạnh", 60, "common"),
    _i("skin", "sunset", "Cam hoàng hôn", 60, "common"),
    _i("skin", "ocean", "Xanh đại dương", 150, "rare"),
    _i("skin", "sakura", "Hồng anh đào", 150, "rare"),
    _i("skin", "galaxy", "Dải ngân hà", 320, "epic", "Lấp lánh sao trời"),
    _i("skin", "gold", "Nắp chai vàng", 650, "legendary", "Dành cho chiến binh xanh thực thụ"),
    # --- Biểu cảm ---
    _i("expression", "happy", "Vui vẻ", 0, "free"),
    _i("expression", "wink", "Nháy mắt", 40, "common"),
    _i("expression", "laugh", "Cười lớn", 40, "common"),
    _i("expression", "surprised", "Ngạc nhiên", 40, "common"),
    _i("expression", "sleepy", "Buồn ngủ", 40, "common"),
    _i("expression", "cool", "Ngầu lòi", 120, "rare"),
    _i("expression", "love", "Mắt trái tim", 120, "rare"),
    _i("expression", "starry", "Mắt lấp lánh", 120, "rare"),
    _i("expression", "dizzy", "Chóng mặt", 250, "epic", "Phân loại rác nhiều quá!"),
    # --- Kính ---
    _i("eyewear", "round", "Kính tròn", 0, "free", "Cặp kính quen thuộc"),
    _i("eyewear", "none", "Không đeo kính", 0, "free"),
    _i("eyewear", "sunglasses", "Kính râm", 120, "rare"),
    _i("eyewear", "hearts", "Kính trái tim", 140, "rare"),
    _i("eyewear", "monocle", "Kính một mắt", 260, "epic"),
    _i("eyewear", "visor", "Kính VR tương lai", 300, "epic"),
    # --- Mũ ---
    _i("hat", "none", "Không đội mũ", 0, "free"),
    _i("hat", "sprout", "Mầm cây", 50, "common", "Gieo mầm xanh"),
    _i("hat", "party", "Mũ tiệc", 60, "common"),
    _i("hat", "beanie", "Mũ len", 70, "common"),
    _i("hat", "strawhat", "Nón rơm", 130, "rare"),
    _i("hat", "gradcap", "Mũ tốt nghiệp", 150, "rare"),
    _i("hat", "headphones", "Tai nghe", 160, "rare"),
    _i("hat", "crown", "Vương miện", 350, "epic"),
    _i("hat", "halo", "Vầng hào quang", 500, "legendary"),
    # --- Phụ kiện ---
    _i("accessory", "none", "Không phụ kiện", 0, "free"),
    _i("accessory", "bowtie", "Nơ đỏ", 50, "common"),
    _i("accessory", "scarf", "Khăn quàng", 70, "common"),
    _i("accessory", "flag", "Cờ tái chế", 120, "rare"),
    _i("accessory", "medal", "Huy chương", 150, "rare"),
    _i("accessory", "leafwand", "Đũa phép lá", 280, "epic"),
    _i("accessory", "cape", "Áo choàng anh hùng", 320, "epic"),
]

CATALOG_BY_ID: Dict[str, ShopItem] = {item.id: item for item in CATALOG}


class ShopError(Exception):
    pass


def owned_items(user: dict) -> set:
    free = {i.id for i in CATALOG if i.price == 0}
    return free | set(user.get("ownedItems") or [])


def current_look(user: dict) -> dict:
    look = dict(DEFAULT_LOOK)
    look.update({k: v for k, v in (user.get("mascot") or {}).items() if k in SLOTS})
    return look


def buy_updates(user: dict, item_id: str) -> dict:
    item = CATALOG_BY_ID.get(item_id)
    if not item:
        raise ShopError("Vật phẩm không tồn tại.")
    if item_id in owned_items(user):
        raise ShopError("Bạn đã sở hữu vật phẩm này rồi.")
    coins = int(user.get("coins") or 0)
    if coins < item.price:
        raise ShopError(f"Bạn cần thêm {item.price - coins} coin để mua “{item.name}”.")
    look = current_look(user)
    look[item.slot] = item.key
    return {
        "coins": coins - item.price,
        "ownedItems": sorted(set(user.get("ownedItems") or []) | {item_id}),
        "mascot": look,
    }


def equip_updates(user: dict, slot: str, key: str) -> dict:
    if slot not in SLOTS:
        raise ShopError("Ô trang bị không hợp lệ.")
    item_id = f"{slot}:{key}"
    if item_id not in CATALOG_BY_ID:
        raise ShopError("Vật phẩm không tồn tại.")
    if item_id not in owned_items(user):
        raise ShopError("Bạn chưa sở hữu vật phẩm này.")
    look = current_look(user)
    look[slot] = key
    return {"mascot": look}


def catalog_json() -> dict:
    return {
        "slots": list(SLOTS),
        "default_look": DEFAULT_LOOK,
        "items": [
            {"id": i.id, "slot": i.slot, "key": i.key, "name": i.name,
             "price": i.price, "rarity": i.rarity, "description": i.description}
            for i in CATALOG
        ],
        "rewards": {
            k: {"xp": r.xp, "coins": r.coins, "daily_cap": r.daily_cap, "label": r.label}
            for k, r in REWARD_RULES.items()
        },
    }


# ---------------------------------------------------------------------------
# 3) GIAO DỊCH FIRESTORE
# ---------------------------------------------------------------------------
MAX_TXN_ATTEMPTS = 20


def _local_tz():
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo(config.TIMEZONE)
    except Exception:
        return timezone(timedelta(hours=7), "UTC+07")


def today_str() -> str:
    return datetime.now(_local_tz()).strftime("%Y-%m-%d")


def public_state(data: dict) -> dict:
    p = data.get("personality") or {}
    code = p.get("type")
    personality_pub = {"type": code, "percent": p.get("percent") or {}} if code else None
    return {
        "saved": data.get("savedProjects") or [],
        "displayName": data.get("displayName"),
        "tagline": data.get("tagline") or "",
        "avatar": data.get("avatar") if data.get("avatar") in AVATAR_KINDS else "google",
        "xp": int(data.get("xp") or 0),
        "coins": int(data.get("coins") or 0),
        "ownedItems": sorted(owned_items(data)),
        "mascot": current_look(data),
        "personality": personality_pub,
    }


def get_state(user: CurrentUser) -> dict:
    snap = get_db().collection("users").document(user.uid).get()
    return public_state(snap.to_dict() or {})


def grant_reward(user: CurrentUser, action: str, event_key: str, project_id: Optional[str] = None) -> dict:
    from firebase_admin import firestore

    db = get_db()
    user_ref = db.collection("users").document(user.uid)
    event_ref = user_ref.collection("reward_events").document(event_key.replace("/", "_"))
    project_ref = db.collection("projects").document(project_id) if project_id else None
    rule = REWARD_RULES[action]
    today = today_str()

    @firestore.transactional
    def run(txn):
        user_snap = user_ref.get(transaction=txn)
        event_snap = event_ref.get(transaction=txn)
        if project_ref is not None:
            project = project_ref.get(transaction=txn).to_dict()
            if not project or project.get("status") != "approved":
                raise HTTPException(404, "Không tìm thấy dự án.")
        data = user_snap.to_dict() or {}

        if event_snap.exists:
            return {"granted": False, "reason": "already", "state": public_state(data)}
        try:
            updates = reward_updates(data, action, today)
        except RewardDenied as e:
            return {"granted": False, "reason": str(e), "state": public_state(data)}

        if not user_snap.exists:
            updates = {**profile_defaults(user), **updates}
        if action == "project_completed":
            updates["completedProjects"] = firestore.ArrayUnion([project_id])

        txn.set(user_ref, updates, merge=True)
        txn.set(event_ref, {"action": action, "xp": rule.xp, "coins": rule.coins, "at": firestore.SERVER_TIMESTAMP})
        if project_ref is not None:
            txn.update(project_ref, {"executions": firestore.Increment(1)})

        merged = {**data, **{k: v for k, v in updates.items() if k in ("xp", "coins")}}
        if project_id:
            merged["completedProjects"] = [*(data.get("completedProjects") or []), project_id]
        return {
            "granted": True,
            "xp_gained": rule.xp,
            "coins_gained": rule.coins,
            "label": rule.label,
            "state": public_state(merged),
        }

    try:
        return run(db.transaction(max_attempts=MAX_TXN_ATTEMPTS))
    except ValueError:
        return {"granted": False, "reason": "busy", "state": get_state(user)}


def _shop_txn(user: CurrentUser, compute):
    from firebase_admin import firestore

    db = get_db()
    user_ref = db.collection("users").document(user.uid)

    @firestore.transactional
    def run(txn):
        snap = user_ref.get(transaction=txn)
        data = snap.to_dict() or {}
        updates = compute(data)
        if not snap.exists:
            updates = {**profile_defaults(user), **updates}
        txn.set(user_ref, updates, merge=True)
        return public_state({**data, **updates})

    try:
        return run(db.transaction(max_attempts=MAX_TXN_ATTEMPTS))
    except ValueError:
        raise ShopError("Hệ thống đang bận, bạn thử lại sau giây lát nhé.")


# ---------------------------------------------------------------------------
# 4) ENDPOINTS HTTP (/api/me, /api/rewards/*, /api/projects/*, /api/shop/*)
# ---------------------------------------------------------------------------
rewards_router = APIRouter(prefix="/api", tags=["rewards"])
shop_router = APIRouter(prefix="/api/shop", tags=["shop"])
@rewards_router.get("/me")
def api_me(user: CurrentUser = Depends(require_user)):
    return get_state(user)


@rewards_router.get("/leaderboard")
def api_leaderboard(user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    users = get_db().collection("users").order_by("xp", direction=firestore.Query.DESCENDING).limit(5).stream()
    return {"entries": [
        {"name": str(data.get("displayName") or "Người dùng")[:60], "xp": int(data["xp"])}
        for data in (snap.to_dict() for snap in users) if isinstance(data.get("xp"), (int, float))
    ]}


AVATAR_KINDS = ("google", "mbti")


class ProfileBody(BaseModel):
    displayName: str = Field(min_length=1, max_length=40)
    tagline: str = Field(default="", max_length=80)
    avatar: Literal["google", "mbti"] = "google"


@rewards_router.post("/me/profile")
def api_set_profile(body: ProfileBody, user: CurrentUser = Depends(require_user)):
    """Cài đặt hồ sơ: tên hiển thị, câu giới thiệu, kiểu ảnh đại diện."""
    name = " ".join(body.displayName.split())
    if not name:
        raise HTTPException(422, "Tên không được để trống.")
    ref = get_db().collection("users").document(user.uid)
    snap = ref.get()
    updates = {"displayName": name, "tagline": " ".join(body.tagline.split()), "avatar": body.avatar}
    ref.set(updates if snap.exists else {**profile_defaults(user), **updates}, merge=True)
    return public_state({**(snap.to_dict() or {}), **updates})


MAX_SAVED = 200


class SavedBody(BaseModel):
    project_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    saved: bool


@rewards_router.post("/me/saved")
def api_set_saved(body: SavedBody, user: CurrentUser = Depends(require_user)):
    from firebase_admin import firestore

    db = get_db()
    ref = db.collection("users").document(user.uid)

    @firestore.transactional
    def save(txn):
        snap = ref.get(transaction=txn)
        saved = (snap.to_dict() or {}).get("savedProjects") or []
        if body.saved and body.project_id not in saved:
            if len(saved) >= MAX_SAVED:
                raise HTTPException(400, f"Thư viện đã đủ {MAX_SAVED} dự án.")
            saved = [*saved, body.project_id]
        elif not body.saved:
            saved = [p for p in saved if p != body.project_id]
        defaults = {} if snap.exists else profile_defaults(user)
        txn.set(ref, {**defaults, "savedProjects": saved}, merge=True)
        return {"saved": saved}

    return save(db.transaction())


@rewards_router.post("/rewards/daily-login")
def api_daily_login(user: CurrentUser = Depends(require_verified_user)):
    welcome = grant_reward(user, "welcome", "welcome")
    daily = grant_reward(user, "daily_login", f"daily_login:{today_str()}")
    return {"welcome": welcome, "daily": daily, "state": daily["state"]}


class PostReward(BaseModel):
    collection: Literal["posts", "projects"]
    id: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")


@rewards_router.post("/rewards/post")
def api_reward_post(body: PostReward, user: CurrentUser = Depends(require_verified_user)):
    doc = get_doc(body.collection, body.id)
    if not doc:
        raise HTTPException(404, "Không tìm thấy bài viết.")
    if doc.get("author_id") != user.uid:
        raise HTTPException(403, "Bài viết không phải của bạn.")
    if doc.get("status") != "approved":
        raise HTTPException(400, "Bài cần được duyệt trước khi nhận thưởng.")
    action = "project_post" if body.collection == "projects" else "quick_post"
    return grant_reward(user, action, f"{action}:{body.id}")


class LessonReward(BaseModel):
    collection: Literal["lessons", "lesson_projects"]
    id: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")


@rewards_router.post("/rewards/lesson")
def api_reward_lesson(body: LessonReward, user: CurrentUser = Depends(require_verified_user)):
    doc = get_doc(body.collection, body.id)
    if not doc:
        raise HTTPException(404, "Không tìm thấy giáo án.")
    if user.uid not in (doc.get("authorId"), doc.get("uid")):
        raise HTTPException(403, "Giáo án không phải của bạn.")
    return grant_reward(user, "lesson_saved", f"lesson_saved:{body.collection}:{body.id}")


@rewards_router.post("/projects/{project_id}/complete")
def api_complete_project(project_id: str, user: CurrentUser = Depends(require_verified_user)):
    return grant_reward(user, "project_completed", f"project_completed:{project_id}", project_id=project_id)


@shop_router.get("/catalog")
def api_catalog():
    return catalog_json()


class BuyBody(BaseModel):
    item_id: str


@shop_router.post("/buy")
def api_buy(body: BuyBody, user: CurrentUser = Depends(require_user)):
    try:
        return _shop_txn(user, lambda data: buy_updates(data, body.item_id))
    except ShopError as e:
        raise HTTPException(400, str(e))


class EquipBody(BaseModel):
    slot: str
    key: str


@shop_router.post("/equip")
def api_equip(body: EquipBody, user: CurrentUser = Depends(require_user)):
    try:
        return _shop_txn(user, lambda data: equip_updates(data, body.slot, body.key))
    except ShopError as e:
        raise HTTPException(400, str(e))
