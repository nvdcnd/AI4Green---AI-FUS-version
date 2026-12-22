"""Luồng API với Firestore và AI giả lập."""
from datetime import datetime
from io import BytesIO

import pytest
from firebase_admin import firestore
from PIL import Image

import app as main
import classes
import detect
import economy
import firebase_auth
import idea_studio
import lesson_plan
import personality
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

    def where(self, *, filter):
        return Query(self, [(filter.field_path, filter.value)])

    def order_by(self, key, direction):
        return Query(self, [], order=key)


class Query:
    def __init__(self, col, conds, n=None, order=None):
        self.col, self.conds, self.n, self.order = col, conds, n, order

    def limit(self, n):
        return Query(self.col, self.conds, n, self.order)

    def stream(self, transaction=None):
        pre = self.col.path + "/"
        hits = [Doc(self.col.store, p).get() for p, d in list(self.col.store.items())
                if p.startswith(pre) and "/" not in p[len(pre):] and all(d.get(f) == v for f, v in self.conds)]
        if self.order:
            hits = sorted((s for s in hits if self.order in s.to_dict()), key=lambda s: -s.to_dict()[self.order])
        return hits[: self.n] if self.n else hits


class Txn:
    def set(self, ref, data, merge=False):
        ref.set(data, merge)

    def update(self, ref, data):
        ref.update(data)

    def delete(self, ref):
        ref.delete()


class FakeDB:
    def __init__(self):
        self.store = {}

    def collection(self, name):
        return Col(self.store, name)

    def transaction(self, **_):
        return Txn()

    def get_all(self, refs):
        return (ref.get() for ref in refs)


@pytest.fixture
def db(monkeypatch):
    fake = FakeDB()
    for mod in (firebase_auth, economy, classes, personality):
        monkeypatch.setattr(mod, "get_db", lambda: fake)
    monkeypatch.setattr(firestore, "transactional", lambda f: f)
    return fake


@pytest.fixture
def me(client):
    user = CurrentUser(uid="u1", email="em@example.com", name="Em Xanh", email_verified=True)
    main.app.dependency_overrides[require_user] = lambda: user
    return user


def test_profile_and_leaderboard(client, db, me):
    c = client
    assert c.get("/api/me").status_code == 200 and "role" not in c.get("/api/me").json()
    assert c.post("/api/me/role", json={"role": "student"}).status_code == 404
    assert c.post("/api/me/profile", json={"displayName": "Bé Na"}).status_code == 200
    assert db.store["users/u1"]["displayName"] == "Bé Na"
    db.store["users/kid"] = {"displayName": "Greenie", "email": "private@example.com", "xp": 123, "coins": 555}
    assert c.get("/api/leaderboard").json() == {"entries": [{"name": "Greenie", "xp": 123}]}


def test_lesson(client, me, monkeypatch):
    c = client
    monkeypatch.setattr(lesson_plan, "ask_ai", lambda prompt: ({"title": "Xe", "activities": []}, "vai"))
    body = {"level": "THCS", "subject": "Vật lí", "grade": "8", "topic": "Xe bóng bay"}
    for _ in range(8):
        r = c.post("/api/ai/lesson", json=body).json()
        assert r["engine"] == "vai" and "Hoạt động 1" in r["html"] and "quota" not in r, r
    monkeypatch.setattr(lesson_plan, "ask_ai", lambda prompt: (
        {"rows": [{"criterion": "An toàn", "good": "<b>x</b>", "pass": "y", "retry": "z"}]}, "vai"))
    ex = c.post("/api/ai/lesson/extra", json={"kind": "rubric", "lesson": body}).json()
    assert "Bảng tiêu chí" in ex["html"] and "An toàn" in ex["html"] and "<b>x" not in ex["html"], ex

    def broken(prompt):
        raise lesson_plan.VaiError("chi tiết nội bộ")
    monkeypatch.setattr(lesson_plan, "ask_ai", broken)
    response = c.post("/api/ai/lesson", json=body)
    assert response.status_code == 502 and "chi tiết nội bộ" not in response.text


def test_scan_quota(client, me, monkeypatch):
    async def fake_detect(img):
        return {"items": []}

    monkeypatch.setattr(detect, "detect_image", fake_detect)
    buf = BytesIO()
    Image.new("RGB", (8, 8)).save(buf, "PNG")

    def scan():
        return client.post("/predict/", files={"file": ("a.png", buf.getvalue(), "image/png")})

    main.app.dependency_overrides[firebase_auth.optional_user] = lambda: me
    assert all(scan().json()["scans_left"] is None for _ in range(7))
    main.app.dependency_overrides[firebase_auth.optional_user] = lambda: None
    assert [scan().json()["scans_left"] for _ in range(5)] == [4, 3, 2, 1, 0]
    r = scan()
    assert r.status_code == 429 and "Đăng nhập" in r.json()["detail"], r.text


def test_save_project(client, db, me):
    c = client
    assert c.post("/api/me/saved", json={"project_id": "abc", "saved": True}).json()["saved"] == ["abc"]
    assert c.post("/api/me/saved", json={"project_id": "abc", "saved": True}).json()["saved"] == ["abc"]
    assert c.get("/api/me").json()["saved"] == ["abc"]
    assert c.post("/api/me/saved", json={"project_id": "../x", "saved": True}).status_code == 422
    assert c.post("/api/me/saved", json={"project_id": "abc", "saved": False}).json()["saved"] == []


def test_class_lifecycle(client, db, me):
    c = client
    assert c.post("/api/classes", json={"name": "  "}).status_code == 422
    cl = c.post("/api/classes", json={"name": "5A"}).json()
    assert len(cl["code"]) == 6 and c.post("/api/classes/join", json={"code": cl["code"]}).status_code == 400
    db.store["users/kid"] = {"displayName": "Bé Bi", "xp": 30, "completedProjects": ["p1", "p2"]}
    main.app.dependency_overrides[require_user] = lambda: CurrentUser(uid="kid", email_verified=True)
    assert c.post("/api/classes/join", json={"code": "ZZZZZZ"}).status_code == 404
    assert c.post("/api/classes/join", json={"code": cl["code"].lower()}).json()["name"] == "5A"
    assert c.get("/api/classes").json()["joined"][0]["name"] == "5A"
    assert c.delete(f"/api/classes/{cl['id']}").status_code == 404           # không phải chủ lớp
    assert c.delete(f"/api/classes/{cl['id']}/membership").json()["ok"]
    assert c.get("/api/classes").json()["joined"] == []
    assert c.post("/api/classes/join", json={"code": cl["code"]}).status_code == 200
    main.app.dependency_overrides[require_user] = lambda: me
    owned = c.get("/api/classes").json()["owned"][0]
    assert owned["members"] == [{"uid": "kid", "name": "Bé Bi", "xp": 30, "projects": 2}], owned
    assert c.delete(f"/api/classes/{cl['id']}/members/kid").json()["ok"]
    assert db.store["users/kid"]["classes"] == [] and c.get("/api/classes").json()["owned"][0]["members"] == []
    assert c.delete(f"/api/classes/{cl['id']}").json()["ok"] and c.get("/api/classes").json()["owned"] == []


def test_shop(client, db, me):
    c = client
    items = sorted((i for i in c.get("/api/shop/catalog").json()["items"] if i["price"] > 0), key=lambda i: i["price"])
    cheap, dear = items[0], items[-1]
    db.store["users/u1"] = {"coins": cheap["price"]}
    assert c.post("/api/shop/buy", json={"item_id": cheap["id"]}).json()["coins"] == 0
    assert c.post("/api/shop/buy", json={"item_id": cheap["id"]}).status_code == 400
    assert c.post("/api/shop/buy", json={"item_id": dear["id"]}).status_code == 400
    assert db.store["users/u1"]["coins"] == 0
    assert c.post("/api/shop/buy", json={"item_id": "hat:nope"}).status_code == 400
    assert c.post("/api/shop/equip", json={"slot": dear["slot"], "key": dear["key"]}).status_code == 400
    assert c.post("/api/shop/equip", json={"slot": cheap["slot"], "key": cheap["key"]}).json()["mascot"][cheap["slot"]] == cheap["key"]

def test_idea(client, me, monkeypatch):
    monkeypatch.setattr(idea_studio, "generate", lambda *a, **k:
                        '{"title": "Xe gió", "steps": ["a","b"], "steam": ["S","E"], "svg": "<svg><rect/></svg>"}')
    d = client.post("/api/ai/idea", json={"idea": "xe chạy bằng gió", "materials": ["chai nhựa"]}).json()
    assert d["title"] == "Xe gió" and d["steps"] == ["a", "b"] and d["steam"] == "SE" and "onload" not in d["svg"], d


def test_pending_content_cannot_award_rewards(client, db, me):
    project = db.store.setdefault("projects/abc", {"author_id": me.uid, "status": "pending", "executions": 0})
    reward = {"collection": "projects", "id": "abc"}
    assert client.post("/api/projects/abc/complete").status_code == 404
    assert client.post("/api/rewards/post", json=reward).status_code == 400
    project["status"] = "approved"
    assert client.post("/api/rewards/post", json=reward).json()["granted"]
    assert client.post("/api/rewards/post", json=reward).json()["reason"] == "already"
    assert client.post("/api/projects/abc/complete").json()["granted"]
    assert client.post("/api/projects/abc/complete").json()["reason"] == "already"
    assert db.store["projects/abc"]["executions"] == 1
