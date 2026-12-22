"""
Kiểm tra nhanh các chốt bảo mật của backend (không nạp YOLO, không tốn lượt Gemini).

Chạy:  .venv\\Scripts\\python -m tests.test_security      → in "ALL OK" nếu mọi thứ ổn.
"""
import io
import os
from collections import deque

os.environ["SKIP_MODEL_WARMUP"] = "1"

from fastapi.testclient import TestClient
from PIL import Image

import app as main
import config
import gemini_ai


def boom():
    raise RuntimeError("secret-internal-detail")


main.app.add_api_route("/_boom", boom)

with TestClient(main.app, raise_server_exceptions=False) as c:
    # Lỗi 500 không được lộ chi tiết nội bộ ra trình duyệt
    r = c.get("/_boom")
    assert r.status_code == 500 and "secret" not in r.text, r.text

    # API cần đăng nhập
    assert c.get("/api/me").status_code == 401
    assert c.post("/api/ai/generate", json={"prompt": "hi"}).status_code == 401

    # /predict chỉ nhận ảnh, và từ chối ảnh "bom giải nén" (81 MP nhưng file chỉ vài KB)
    assert c.post("/predict", files={"file": ("a.txt", b"hello", "text/plain")}).status_code == 400
    buf = io.BytesIO()
    Image.new("1", (9000, 9000)).save(buf, "PNG")
    assert c.post("/predict", files={"file": ("b.png", buf.getvalue(), "image/png")}).status_code == 400

    # Hết ngân sách Gemini thì từ chối gọi thêm
    config.GEMINI_VERIFY_PER_HOUR = 0
    assert gemini_ai.verify_budget_ok() is False

    # Web khác cổng/tên miền phải gọi được mọi phương thức API dùng (xoá lớp là DELETE)
    for method in ("GET", "POST", "DELETE"):
        r = c.options("/api/classes/x", headers={"Origin": "http://localhost:5500", "Access-Control-Request-Method": method})
        assert r.status_code == 200, (method, r.text)

# Chức năng AI cần đăng nhập (không còn chia vai)
with TestClient(main.app, raise_server_exceptions=False) as c:
    assert c.post("/api/ai/lesson", json={"level": "THCS", "subject": "Lí"}).status_code == 401

# Cửa sổ trượt: đúng `limit` lượt, lượt tiếp theo bị chặn
q = deque()
assert gemini_ai._take(q, 2) and gemini_ai._take(q, 2) and not gemini_ai._take(q, 2)

# --- Xưởng ý tưởng: SVG của AI bị lọc sạch ---
import idea_studio
dirty = 'xx<svg viewBox="0 0 4 4" onload="alert(1)"><script>alert(2)</script><a href="javascript:x"><rect/></a><image href="http://e/x.png"/><rect style="fill:url(http://evil)" onclick=\'y\'/><text>Xe</text></svg>yy'
clean = idea_studio.clean_svg(dirty)
assert clean.startswith("<svg") and "Xe" in clean and "xmlns" in clean, clean
for bad in ("onload", "onclick", "<script", "javascript:", "http://e", "evil", "<image", "<a "):
    assert bad not in clean, (bad, clean)
assert idea_studio.clean_svg("no svg here") is None and idea_studio.clean_svg("<svg>" + "x" * 50000 + "</svg>") is None
with TestClient(main.app) as c:
    assert c.post("/api/ai/idea", json={"idea": "xe chạy bằng gió"}).status_code == 401

# VAI: JSON hỏng (mã \u, khoá lạ) bị loại để chuyển sang Gemini; JSON bọc trong chuỗi vẫn đọc được
from lesson_plan import vai_json
assert vai_json('{"title": "Xe bóng bay", "knowledge": ["a"]}') == {"title": "Xe bóng bay", "knowledge": ["a"]}
assert vai_json('"{\\"title\\": \\"X\\"}"') == {"title": "X"}
assert vai_json('{"\\u0074itle": "x"}') is None
assert vai_json('{"title": "x", "a": {"\\t product": "y"}}') is None
assert vai_json('{"Tiêu đề": "x"}') is None
assert vai_json("không phải json") is None
assert vai_json('{ \\"title\\": \\"Xe\\", \\"knowledge\\": [\\"a\\"] }') == {"title": "Xe", "knowledge": ["a"]}
assert vai_json('{ "\\"title\\"": "\\"Xe\\"" }') == {"title": "Xe"}

print("ALL OK")
