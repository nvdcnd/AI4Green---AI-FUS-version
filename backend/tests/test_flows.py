"""
Kiểm tra các luồng khi ĐÃ ĐĂNG NHẬP (hồ sơ, giáo án, quét ảnh, thư viện, lớp học, cửa hàng, ý tưởng).
Dùng Firestore giả trong RAM và AI giả → không ghi dữ liệu thật, không tốn lượt AI.

Chạy:  .venv\\Scripts\\python -m tests.test_flows      → in "FLOWS OK".
"""
import os
from datetime import datetime

os.environ["SKIP_MODEL_WARMUP"] = "1"

from fastapi.testclient import TestClient
from firebase_admin import firestore

import app as main
import classes
import economy
import firebase_auth
import idea_studio
import lesson_plan
from firebase_auth import CurrentUser, require_user


# ---------- Firestore giả ----------
def _apply(old, new, merge):
    out = dict(old) if merge else {}
    for k, v in new.items():
        name = type(v).__name__
        if name == "Increment":
            out[k] = out.get(k, 0) + v.value
        elif name == "ArrayUnion":
            out[k] = list(out.get(k, [])) + [x for x in v.values if x not in out.get(k, [])]
        elif name == "ArrayRemove":
            out[k] = [x for x in out.get(k, []) if x not in v.values]
        elif v is firestore.SERVER_TIMESTAMP:
            out[k] = datetime.now()
        elif isinstance(v, dict) and merge and isinstance(out.get(k), dict):
            out[k] = _apply(out[k], v, True)
        else:
            out[k] = v
    return out


class Snap:
    def __init__(self, d, ref=None):
        self._d, self.reference = d, ref
        self.id = ref.path.rsplit("/", 1)[-1] if ref else None

    @property
    def exists(self):
        return self._d is not None

    def to_dict(self):
        return dict(self._d) if self._d is not None else None


class Doc:
    def __init__(self, store, path):
        self.store, self.path = store, path
        self.id = path.rsplit("/", 1)[-1]

    def get(self, transaction=None):
        return Snap(self.store.get(self.path), self)

    def delete(self):
        self.store.pop(self.path, None)

    def set(self, data, merge=False):
        self.store[self.path] = _apply(self.store.get(self.path) or {}, data, merge)

    def update(self, data):
        assert self.path in self.store, f"update on missing doc {self.path}"
        self.set(data, merge=True)

    def collection(self, name):
        return Col(self.store, f"{self.path}/{name}")


class Col:
    def __init__(self, store, path):
        self.store, self.path = store, path

    def document(self, doc_id=None):
        return Doc(self.store, f"{self.path}/{doc_id or 'auto%d' % len(self.store)}")

    def where(self, field, op, value):
        return Query(self, [(field, value)])


class Query:
    def __init__(self, col, conds, n=None):
        self.col, self.conds, self.n = col, conds, n

    def where(self, field, op, value):
        return Query(self.col, self.conds + [(field, value)], self.n)

    def limit(self, n):
        return Query(self.col, self.conds, n)

    def stream(self):
        pre = self.col.path + "/"
        hits = [Doc(self.col.store, p).get() for p, d in list(self.col.store.items())
                if p.startswith(pre) and "/" not in p[len(pre):] and all(d.get(f) == v for f, v in self.conds)]
        return hits[: self.n] if self.n else hits


class Txn:
    def set(self, ref, data, merge=False):
        ref.set(data, merge)

    def update(self, ref, data):
        ref.update(data)


class FakeDB:
    def __init__(self):
        self.store = {}

    def collection(self, name):
        return Col(self.store, name)

    def transaction(self, **_):
        return Txn()


db = FakeDB()
for mod in (firebase_auth, economy, classes):
    mod.get_db = lambda: db
firestore.transactional = lambda f: f

me = CurrentUser(uid="u1", email="em@example.com", name="Em Xanh", picture=None)
main.app.dependency_overrides[require_user] = lambda: me
user = lambda: db.store.get("users/u1") or {}

with TestClient(main.app) as c:
    # Hồ sơ (không còn chia vai)
    assert c.get("/api/me").status_code == 200 and "role" not in c.get("/api/me").json()
    assert c.post("/api/me/role", json={"role": "student"}).status_code == 404
    assert c.post("/api/me/profile", json={"displayName": "Bé Na"}).status_code == 200
    assert user()["displayName"] == "Bé Na"

    # Ai đăng nhập cũng soạn giáo án được: miễn phí, không giới hạn; AI lỗi → 502
    lesson_plan.ask_ai = lambda prompt: ({"title": "Xe", "activities": []}, "vai")
    body = {"level": "THCS", "subject": "Vật lí", "grade": "8", "topic": "Xe bóng bay"}
    for _ in range(8):
        r = c.post("/api/ai/lesson", json=body).json()
        assert r["engine"] == "vai" and "Hoạt động 1" in r["html"] and "quota" not in r, r
    lesson_plan.ask_ai = lambda prompt: ({"rows": [{"criterion": "An toàn", "good": "<b>x</b>", "pass": "y", "retry": "z"}]}, "vai")
    ex = c.post("/api/ai/lesson/extra", json={"kind": "rubric", "lesson": body}).json()
    assert "Bảng tiêu chí" in ex["html"] and "An toàn" in ex["html"] and "<b>x" not in ex["html"], ex

    def broken(prompt):
        raise lesson_plan.VaiError("hỏng")
    lesson_plan.ask_ai = broken
    assert c.post("/api/ai/lesson", json=body).status_code == 502

    # Đã đăng nhập: quét không giới hạn; khách: 5 lượt/ngày
    import detect
    async def fake_detect(img):
        return {"items": []}
    detect.detect_image = fake_detect
    from io import BytesIO
    from PIL import Image
    buf = BytesIO(); Image.new("RGB", (8, 8)).save(buf, "PNG")
    scan = lambda: c.post("/predict/", files={"file": ("a.png", buf.getvalue(), "image/png")}, headers={"Authorization": "Bearer x"})
    main.app.dependency_overrides[firebase_auth.optional_user] = lambda: me
    assert all(scan().json()["scans_left"] is None for _ in range(7))
    # Khách chưa đăng nhập: 5 lượt/ngày theo IP
    main.app.dependency_overrides[firebase_auth.optional_user] = lambda: None
    assert [scan().json()["scans_left"] for _ in range(5)] == [4, 3, 2, 1, 0]
    r = scan(); assert r.status_code == 429 and "Đăng nhập" in r.json()["detail"], r.text
    main.app.dependency_overrides.pop(firebase_auth.optional_user)

    # Thư viện cá nhân: ai đăng nhập cũng lưu được, không cần gói
    assert c.post("/api/me/saved", json={"project_id": "abc", "saved": True}).json()["saved"] == ["abc"]
    assert c.get("/api/me").json()["saved"] == ["abc"]
    assert c.post("/api/me/saved", json={"project_id": "../x", "saved": True}).status_code == 422
    assert c.post("/api/me/saved", json={"project_id": "abc", "saved": False}).json()["saved"] == []

    # Lớp học: ai cũng tạo được; người khác vào bằng mã; chủ lớp thấy tiến độ, xoá được thành viên
    cl = c.post("/api/classes", json={"name": "5A"}).json()
    assert len(cl["code"]) == 6 and c.post("/api/classes/join", json={"code": cl["code"]}).status_code == 400
    db.store["users/kid"] = {"displayName": "Bé Bi", "xp": 30, "completedProjects": ["p1", "p2"]}
    main.app.dependency_overrides[require_user] = lambda: CurrentUser(uid="kid")
    assert c.post("/api/classes/join", json={"code": "ZZZZZZ"}).status_code == 404
    assert c.post("/api/classes/join", json={"code": cl["code"].lower()}).json()["name"] == "5A"
    assert c.get("/api/classes").json()["joined"][0]["name"] == "5A"
    assert c.delete(f"/api/classes/{cl['id']}").status_code == 404           # không phải chủ lớp
    main.app.dependency_overrides[require_user] = lambda: me
    owned = c.get("/api/classes").json()["owned"][0]
    assert owned["members"] == [{"uid": "kid", "name": "Bé Bi", "xp": 30, "projects": 2}], owned
    assert c.delete(f"/api/classes/{cl['id']}/members/kid").json()["ok"]
    assert db.store["users/kid"]["classes"] == [] and c.get("/api/classes").json()["owned"][0]["members"] == []
    assert c.delete(f"/api/classes/{cl['id']}").json()["ok"] and c.get("/api/classes").json()["owned"] == []

    # Cửa hàng Green Coin: đủ coin mới mua được, không mua trùng, chỉ mặc đồ đã có
    items = sorted((i for i in c.get("/api/shop/catalog").json()["items"] if i["price"] > 0), key=lambda i: i["price"])
    cheap, dear = items[0], items[-1]
    db.store["users/u1"]["coins"] = cheap["price"]
    assert c.post("/api/shop/buy", json={"item_id": cheap["id"]}).json()["coins"] == 0
    assert c.post("/api/shop/buy", json={"item_id": cheap["id"]}).status_code == 400
    assert c.post("/api/shop/buy", json={"item_id": dear["id"]}).status_code == 400 and user()["coins"] == 0
    assert c.post("/api/shop/buy", json={"item_id": "hat:nope"}).status_code == 400
    assert c.post("/api/shop/equip", json={"slot": dear["slot"], "key": dear["key"]}).status_code == 400
    assert c.post("/api/shop/equip", json={"slot": cheap["slot"], "key": cheap["key"]}).json()["mascot"][cheap["slot"]] == cheap["key"]

    # Xưởng ý tưởng (trong Tạo dự án): kết quả AI được cắt gọn, SVG lọc sạch
    idea_studio.generate = lambda *a, **k: '{"title": "Xe gió", "steps": ["a","b"], "steam": ["S","E"], "svg": "<svg onload=\\"x\\"><rect/></svg>"}'
    d = c.post("/api/ai/idea", json={"idea": "xe chạy bằng gió", "materials": ["chai nhựa"]}).json()
    assert d["title"] == "Xe gió" and d["steps"] == ["a", "b"] and d["steam"] == "SE" and "onload" not in d["svg"], d

main.app.dependency_overrides.clear()
print("FLOWS OK")
