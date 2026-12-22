"""Kiểm tra đầu vào, xác thực và định dạng phản hồi mà không gọi dịch vụ thật."""
import base64
from io import BytesIO

import pytest
from PIL import Image

import app
import config
import detect
import gemini_ai
import learning_tools
from firebase_auth import CurrentUser, require_user
from idea_studio import clean_svg
from lesson_plan import vai_json


def encoded_image(fmt="PNG", size=(12, 8), **options):
    buf = BytesIO()
    Image.new("RGB", size, color="red").save(buf, fmt, **options)
    return buf.getvalue()


def test_health_and_server_error(client):
    def fail():
        raise RuntimeError("secret-internal-detail")

    app.app.add_api_route("/_test_error", fail)
    try:
        assert client.get("/health").json()["status"] == "running"
        response = client.get("/_test_error")
        assert response.status_code == 500 and "secret-internal-detail" not in response.text
    finally:
        app.app.router.routes.pop()


@pytest.mark.parametrize("method", ["GET", "POST", "DELETE"])
def test_cors(client, method):
    for origin, expected in [("http://localhost:5500", 200), ("https://unrelated.example", 400)]:
        response = client.options("/api/classes/x", headers={"Origin": origin, "Access-Control-Request-Method": method})
        assert response.status_code == expected
        assert response.headers.get("access-control-allow-origin") == (origin if expected == 200 else None)


def test_auth_for_paid_api_operations(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/leaderboard").status_code == 401
    assert client.post("/api/ai/generate", json={"prompt": "test"}).status_code == 404
    assert client.post("/api/ai/idea", json={"idea": "Xe chạy bằng gió"}).status_code == 401
    lesson = {"level": "THCS", "subject": "Vật lí"}
    assert client.post("/api/ai/lesson", json=lesson).status_code == 401
    app.app.dependency_overrides[require_user] = lambda: CurrentUser(uid="new")
    assert client.post("/api/ai/lesson", json=lesson).status_code == 403
    assert client.post("/api/rewards/daily-login").status_code == 403


def test_predict_validates_and_rotates_image(client, monkeypatch):
    async def infer(image):
        return {"shape": list(image.size)}

    monkeypatch.setattr(detect, "detect_image", infer)
    png = encoded_image()
    assert client.post("/predict", files={"file": ("x.txt", b"x", "text/plain")}).status_code == 400
    assert client.post("/predict", files={"file": ("x.jpg", png, "image/jpeg")}).status_code == 400
    assert client.post("/predict", files={"file": ("x.png", png[:30], "image/png")}).status_code == 400
    monkeypatch.setattr("image_input.MAX_PIXELS", 1000)
    assert client.post("/predict", files={"file": ("x.png", encoded_image(size=(40, 40)), "image/png")}).status_code == 400
    exif = Image.Exif()
    exif[274] = 6
    jpeg = encoded_image("JPEG", exif=exif)
    assert client.post("/predict", files={"file": ("x.jpg", jpeg, "image/jpeg")}).json() == {
        "shape": [8, 12],
        "scans_left": 4,
    }


def test_guest_quota_expires_and_bounds_memory(monkeypatch):
    monkeypatch.setattr(detect, "_guest_scans", {})
    monkeypatch.setattr(detect, "MAX_GUEST_IPS", 1)
    monkeypatch.setattr(detect, "today_str", lambda: "2026-12-01")
    assert detect.take_scan(None, "192.0.2.1") == 4
    with pytest.raises(detect.HTTPException) as denial:
        detect.take_scan(None, "192.0.2.2")
    assert denial.value.status_code == 429
    monkeypatch.setattr(detect, "today_str", lambda: "2026-12-02")
    assert detect.take_scan(None, "192.0.2.2") == 4
    assert set(detect._guest_scans) == {"192.0.2.2"}


def test_ai_limits_apply_to_all_users(client, monkeypatch):
    monkeypatch.setattr(config, "AI_TOTAL_PER_HOUR", 2)
    monkeypatch.setattr(config, "AI_CALLS_PER_HOUR", 1)
    monkeypatch.setattr(config, "GEMINI_VERIFY_PER_HOUR", 0)
    assert not gemini_ai.verify_budget_ok()
    gemini_ai._rate_limit("first")
    with pytest.raises(gemini_ai.HTTPException):
        gemini_ai._rate_limit("first")
    gemini_ai._rate_limit("second")
    with pytest.raises(gemini_ai.HTTPException):
        gemini_ai._rate_limit("third")


def test_worksheet_and_grade_contract(client, monkeypatch):
    app.app.dependency_overrides[require_user] = lambda: CurrentUser(uid="teacher", email_verified=True)
    calls = []

    def generate(parts, *_args, **_kwargs):
        calls.append(parts)
        return '{"student":"<p>Đề bài</p>", "teacher":"<p>Đáp án</p>", "feedback":"<p>Nhận xét</p>"}'

    monkeypatch.setattr(learning_tools, "generate", generate)
    worksheet = {"kind": "group", "topic": "Tái chế", "subject": "Khoa học"}
    assert client.post("/api/ai/worksheet", json=worksheet).json()["student"] == "<p>Đề bài</p>"
    assert client.post("/api/ai/worksheet", json={**worksheet, "prompt": "extra"}).status_code == 422
    photo = base64.b64encode(encoded_image()).decode()
    assert client.post("/api/ai/grade", json={"image_base64": photo, "anonymized": False}).status_code == 422
    assert client.post("/api/ai/grade", json={"image_base64": "bad", "anonymized": True}).status_code == 400
    assert client.post("/api/ai/grade", json={"image_base64": photo, "anonymized": True}).json() == {
        "feedback": "<p>Nhận xét</p>"
    }
    assert len(calls) == 2 and calls[1][1]["inline_data"]["mime_type"] == "image/jpeg"


def test_request_size_and_validation_do_not_echo_input(client):
    app.app.dependency_overrides[require_user] = lambda: CurrentUser(uid="teacher", email_verified=True)
    url = "/api/ai/worksheet"
    large = b'{"subject":"' + b"x" * 33_000 + b'"}'
    assert client.post(url, content=large).status_code == 413
    assert client.post(url, content=iter([large[:20_000], large[20_000:]])).status_code == 413
    response = client.post("/api/ai/grade", json={"image_base64": "private-image", "anonymized": False})
    assert response.status_code == 422 and "private-image" not in response.text


def test_svg_keeps_shapes_and_drops_unsupported_markup():
    clean = clean_svg('<svg viewBox="0 0 4 4"><image/><rect width="2" style="fill:red"/><text>Xe</text></svg>')
    assert clean.startswith("<svg") and "xmlns" in clean and "<text>Xe</text>" in clean
    assert "<rect" in clean and "<image" not in clean and "style=" not in clean
    assert clean_svg("<svg><text></svg>") is None
    assert clean_svg("<svg>" + "x" * 50_000 + "</svg>") is None


@pytest.mark.parametrize(("text", "expected"), [
    ('{"title": "Xe bóng bay", "knowledge": ["a"]}', {"title": "Xe bóng bay", "knowledge": ["a"]}),
    ('"{\\"title\\": \\"X\\"}"', {"title": "X"}),
    ('{"title": "T\\u00e1i ch\\u1ebf"}', {"title": "Tái chế"}),
    ('{"title": "x", "a": {"\\t product": "y"}}', None),
    ('{"Tiêu đề": "x"}', None),
])
def test_vai_json(text, expected):
    assert vai_json(text) == expected
