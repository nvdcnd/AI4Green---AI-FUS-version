# AI 4 Green 🌱

Nền tảng giáo dục tái chế: **AI nhận diện rác → gợi ý dự án tái chế → cộng đồng chia sẻ → giáo viên soạn giáo án**.
Tái chế xong, người dùng nhận **XP + Green Coin** để mua đồ cho mascot **Greenie**.

| Phần | Thư mục | Công nghệ | Chạy ở |
|---|---|---|---|
| Website (Frontend) | `frontend/` | HTML / CSS / JavaScript thuần | Cloudflare Pages |
| API (Backend) | `backend/` | FastAPI · YOLO · Gemini · Firebase Admin | Render / Railway / HF Spaces |
| Dữ liệu | `firebase/` | Firebase Auth (Google) · Firestore | Firebase |

## Cấu trúc thư mục

```
AI4Green/
├── chay-backend.bat       ← chạy API (tự cài thư viện lần đầu): nháy đúp file này
├── frontend/              ← WEBSITE: deploy NGUYÊN thư mục này lên Cloudflare Pages
│   ├── index.html · login.html · 404.html · _headers
│   ├── detect/            ← quét rác, gợi ý dự án
│   ├── huong-dan-3d/      ← du-an.html (hướng dẫn 3D) · the-on-tap.html (flashcard)
│   ├── community/         ← cộng đồng, tạo dự án
│   ├── lesson/            ← soạn giáo án
│   ├── lop-hoc/           ← lớp học
│   ├── profile/           ← Greenie, thư viện, cửa hàng
│   ├── cai-dat/           ← hồ sơ, cài đặt
│   ├── admin/             ← quản trị
│   ├── assets/css/        ← base/ dùng chung · pages/ theo trang
│   ├── assets/js/         ← core/ dùng chung · pages/ theo trang
│   └── tests/             ← test bộ gợi ý dự án
├── backend/               ← API (KHÔNG đưa lên Cloudflare)
│   ├── app.py             ← cửa vào; đầu file liệt kê việc của từng file
│   ├── models/best.pt     ← model YOLO
│   └── tests/             ← test_security.py · test_flows.py
├── firebase/              ← firestore.rules
└── scripts/               ← deploy-web.bat · build-mascots.js · train-yolo-colab.ipynb
```

Mọi tính năng miễn phí, không chia vai: ai đăng nhập cũng dùng được hết. Khách chưa đăng nhập quét được 5 ảnh/ngày.

> **Lưu ý khi deploy web:** Chỉ kéo thư mục `frontend/` lên Cloudflare Pages để `.env`, `serviceAccount.json` trong `backend/` không bao giờ bị lộ.

## Bắt đầu nhanh

```bash
# 1. Website → http://localhost:5500
#    (KHÔNG nháy đúp file .html — trình duyệt sẽ chặn JavaScript, tab và nút không chạy)
cd frontend
python -m http.server 5500

# 2. Backend (mở cửa sổ dòng lệnh khác, từ thư mục gốc) → http://localhost:8000
#    Windows có thể nháy đúp chay-backend.bat; file này còn mở ngrok bằng tên miền của nhóm,
#    người khác dùng thì đổi dòng NGROK_DOMAIN ở đầu file.
cd backend
python -m venv .venv && .venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                               # điền GEMINI_API_KEY, VAI_API_KEY, service account
uvicorn app:app --reload --port 8000                 # tài liệu API: http://localhost:8000/docs
```

**Chạy test** (không ghi dữ liệu thật, không tốn lượt AI):

```bash
cd backend
.venv\Scripts\python -m tests.test_security
.venv\Scripts\python -m tests.test_flows
node ../frontend/tests/recommend.test.js
```

**Deploy website:** Cloudflare → Workers & Pages → project → *Create deployment* → **kéo thư mục `frontend`** → Deploy (hoặc nháy đúp `scripts\deploy-web.bat`).

## Sửa nhanh — sửa ở đâu?

| Muốn… | Sửa file |
|---|---|
| Đổi địa chỉ backend, Firebase, email admin, key ImgBB (ảnh bài viết) | `frontend/assets/js/core/config.js` |
| Đổi số coin thưởng, giá đồ Greenie | `backend/economy.py` |
| Thêm hình mascot mới | `frontend/assets/js/core/mascot.js` + `backend/economy.py` |
| Vẽ lại ảnh Greenie trên web (logo, minh hoạ) | `scripts/build-mascots.js` → chạy `node scripts/build-mascots.js` |
| Đổi màu thương hiệu, phông chữ | `frontend/assets/css/base/tokens.css` |
| Đổi câu hỏi / 16 phiên bản Greenie tính cách | `backend/personality.py` |
| Thêm/đổi tên vật liệu nhận diện | `backend/detect.py` |
| Đổi quyền đọc/ghi dữ liệu | `firebase/firestore.rules` |
| Đổi model Gemini, ngưỡng tin cậy | `backend/.env` (xem `.env.example`) |
| Giao diện một trang | `frontend/assets/css/pages/<trang>.css` · `frontend/assets/js/pages/<trang>.js` |
