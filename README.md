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
│   └── tests/             ← test web và Playwright
├── backend/               ← API (KHÔNG đưa lên Cloudflare)
│   ├── app.py             ← cửa vào; đầu file liệt kê việc của từng file
│   ├── models/best.pt     ← model YOLO
│   └── tests/             ← test_security.py · test_flows.py
├── firebase/              ← firestore.rules
└── scripts/               ← deploy-web.bat · build-mascots.js · train-yolo-colab.ipynb
```

Các tính năng học và thực hành miễn phí. Tài khoản đã xác minh email có thể đăng bài, dùng AI cho giáo án và nhận thưởng. Khách có 5 lượt quét mỗi ngày theo địa chỉ kết nối.

> **Lưu ý khi deploy web:** Chỉ kéo thư mục `frontend/` lên Cloudflare Pages để `.env`, `serviceAccount.json` trong `backend/` không bao giờ bị lộ.

## Bắt đầu nhanh

```bash
# 1. Website → http://localhost:5500
#    (KHÔNG nháy đúp file .html — trình duyệt sẽ chặn JavaScript, tab và nút không chạy)
cd frontend
python -m http.server 5500

# 2. Backend (Python 3.12, chạy ở cửa sổ khác từ thư mục gốc) → http://localhost:8000
#    Windows có thể nháy đúp chay-backend.bat; file này còn mở ngrok bằng tên miền của nhóm,
#    người khác dùng thì đổi dòng NGROK_DOMAIN ở đầu file.
cd backend
python -m venv .venv && .venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                               # điền GEMINI_API_KEY, VAI_API_KEY, service account
uvicorn app:app --reload --port 8000                 # tài liệu API: http://localhost:8000/docs
```

### Chạy test

Dùng Python 3.12, Node.js 24 và JDK 25 trở lên. Các test dùng dữ liệu giả lập hoặc project Firebase Emulator `demo-ai4green`. CI chạy khi push, mở hoặc cập nhật pull request và khi kích hoạt thủ công. [Cấu hình Firestore Emulator](https://firebase.google.com/docs/emulator-suite/install_and_configure)

```bash
# Trong thư mục backend, kích hoạt môi trường ảo trước
cd backend
python -m pip install -r requirements-test.lock
python -m pytest -q

# Từ thư mục gốc của repo
cd ..
npm ci
npm test
npm run test:rules
npx playwright install chromium
npm run test:browser
```

Khi đổi phụ thuộc Python, cập nhật bản khóa bằng `uv pip compile --python-version 3.12 --universal --no-annotate --no-header -o backend/requirements-test.lock backend/requirements-test.txt`. Backend chạy thật cài thêm YOLO từ `backend/requirements.txt`.

Khi chạy CI thủ công, job backend còn kiểm tra `/predict` với `best.pt` trên CPU. Đây là kiểm tra nạp model và suy luận. Cần tập ảnh có nhãn riêng để đo độ chính xác theo từng vật liệu.

### Triển khai

1. Trên staging, cấu hình Firebase Admin, Gemini cho ảnh/phiếu bài tập và VAI nếu dùng để soạn giáo án. API kiểm tra tiến trình qua `GET /health`. Nếu có reverse proxy, cấu hình Uvicorn chỉ tin địa chỉ của proxy do nhóm vận hành. Hạn mức AI và khách nằm trong RAM theo từng tiến trình.
2. Tạo chỉ mục Firestore với `npx firebase deploy --only firestore:indexes --project <project-id>` rồi đợi các chỉ mục sẵn sàng. Sao lưu và rà lại bài cũ trước khi chuyển phiên bản. Bản mới công khai bài có `status: "approved"`. Đưa bài từng được tự đăng mà chưa qua kiểm duyệt về `pending` và dùng Timestamp cho `created_at` để sắp xếp đúng cùng bài mới. Dự án cũ thiếu trạng thái có thể được duyệt từ trang Quản trị.
3. Triển khai backend, [Firestore Rules](firebase/firestore.rules) và giao diện cùng đợt. Chỉ đưa thư mục `frontend/` lên Cloudflare Pages. Đặt URL API HTTPS của môi trường tương ứng trong `frontend/assets/js/core/config.js`.
4. Kiểm tra đăng nhập Google và email xác minh, một vòng đăng → duyệt → nhận thưởng, và một vòng mở → lưu → mở lại giáo án. Ảnh cộng đồng mới được nén và lưu cùng bài Firestore, nên dùng cùng quyền đọc với bài. Ảnh bài làm mới dùng để gọi Gemini, còn thư viện lưu mã bài và nhận xét. Dữ liệu giáo án cũ được đọc theo cấu trúc cũ và chuyển kết quả chấm khi lưu lại.

## Sửa nhanh — sửa ở đâu?

| Muốn… | Sửa file |
|---|---|
| Đổi địa chỉ backend, Firebase, email admin hiển thị | `frontend/assets/js/core/config.js` |
| Đổi số coin thưởng, giá đồ Greenie | `backend/economy.py` |
| Thêm hình mascot mới | `frontend/assets/js/core/mascot.js` + `backend/economy.py` |
| Vẽ lại ảnh Greenie trên web (logo, minh hoạ) | `scripts/build-mascots.js` → chạy `node scripts/build-mascots.js` |
| Đổi màu thương hiệu, phông chữ | `frontend/assets/css/base/tokens.css` |
| Đổi câu hỏi / 16 phiên bản Greenie tính cách | `backend/personality.py` |
| Thêm/đổi tên vật liệu nhận diện | `backend/detect.py` |
| Đổi quyền đọc/ghi dữ liệu | `firebase/firestore.rules` |
| Đổi model Gemini, ngưỡng tin cậy | `backend/.env` (xem `.env.example`) |
| Giao diện một trang | `frontend/assets/css/pages/<trang>.css` · `frontend/assets/js/pages/<trang>.js` |
