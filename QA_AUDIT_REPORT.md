# BÁO CÁO KIỂM THỬ TOÀN DIỆN (QA AUDIT REPORT) — AI 4 GREEN

- **Người thực hiện:** Senior Lead QA / Test Architect (góc nhìn Kỹ thuật · Bảo mật · UX/UI · Ứng dụng thực tế · Logic sản phẩm)
- **Dự án:** `AI4Green` (`c:\Users\Admin\Documents\AI4Green`)
- **Ngày đánh giá:** 22/12/2026
- **Commit khảo sát:** `15161c4` — *AI4Green: website, API và model nhận diện vật liệu tái chế*
- **Phiên bản kiến trúc:** Frontend HTML/CSS/JS thuần (Cloudflare Pages) · Backend FastAPI (Python) · Firebase Auth + Firestore · YOLO (`best.pt`) · Gemini API / Viettel AI (VAI)

> **Kết luận nhanh (Release Gate Verdict):** **CHƯA ĐẠT ĐIỀU KIỆN PHÁT HÀNH (NO-GO FOR PRODUCTION)**
>
> Sản phẩm có ý tưởng giáo dục STEAM tốt, cấu trúc code gọn gàng hơn nhiều dự án sinh viên/hackathon và đã có ý thức bảo mật cơ bản (chuyển API key AI về backend, dùng DOMPurify ở trang Giáo án/Cộng đồng, Transaction cho shop/reward, `firestore.rules`). **Tuy nhiên**, dự án hiện vẫn đang ở mức **prototype/demo**, tồn tại nhiều lỗ hổng bảo mật dữ liệu trẻ em/PII nghiêm trọng, lỗi chặn luồng đăng bài (không có key ImgBB), phụ thuộc backend chạy trên máy cá nhân qua ngrok, thiếu kiểm duyệt nội dung trước khi hiển thị cho học sinh, thiếu chính sách bảo mật dữ liệu (Nghị định 13/2023/NĐ-CP) và có một số thông tin quảng bá/giao diện chưa trung thực hoặc chưa hoạt động.

---

## 1. Phạm vi kiểm thử & Giới hạn môi trường

### 1.1. Đã thực hiện đầy đủ
- Đọc và rà soát toàn bộ mã nguồn backend (`backend/*.py`, `backend/requirements.txt`, `backend/.env.example`, `backend/tests/*.py`).
- Đọc và rà soát `firebase/firestore.rules`, `firebase.json`, `.gitignore`, `chay-backend.bat`, `scripts/deploy-web.bat`, `frontend/_headers`.
- Đọc và rà soát toàn bộ script lõi và trang frontend (`frontend/assets/js/core/*.js`, `frontend/assets/js/pages/*.js`, các file `*.html`).
- Chạy kiểm thử tự động có sẵn & script kiểm tra chéo dữ liệu:
  - `node frontend/tests/recommend.test.js` → **PASS** (`recommend: ALL OK`).
  - `node --check` trên toàn bộ file JS trong `frontend/assets/js/` → **PASS** (không có lỗi cú pháp JS).
  - `py -3.13 -m py_compile` trên toàn bộ file Python trong `backend/` → **PASS** (không có lỗi cú pháp Python).
  - Cross-check tự động:
    - `catalog.js` (26 dự án) ↔ `guides3d.js` (26 hướng dẫn 3D): **Khớp 100%**.
    - `backend/economy.py` (38 vật phẩm) ↔ `mascot.js` (`DRAWABLE`): **Khớp 100%**.
    - `backend/personality.py` (16 tính cách) ↔ `mascot.js` (`AVATARS`) ↔ 16 file SVG avatar: **Khớp 100%**.
    - Kiểm tra broken local links/assets trên toàn bộ file HTML trong `frontend/`: **0 link hỏng**.
    - `backend/detect.py` (31 nhãn vật liệu) ↔ `frontend/assets/js/core/config.js` (13 vật liệu chuẩn + 15 alias): **LỆCH 12 nhãn vật liệu** (xem lỗi `BUG-04`).
  - Kiểm tra `git ls-files` và thư mục `backend/`: không phát hiện `.env` hay `serviceAccount.json` bị commit lên Git.

### 1.2. Giới hạn chưa thể chạy động (Dynamic Runtime)
- Trên máy hiện tại chưa cài môi trường ảo `backend/.venv` và không có `fastapi`, `uvicorn`, `ultralytics`, `firebase-admin` nên **không chạy động** được `backend/tests/test_security.py`, `backend/tests/test_flows.py` và chưa benchmark thực tế độ chính xác model `backend/models/best.pt`.
- Chưa có live credentials (`.env`, `serviceAccount.json`) nên không kiểm thử E2E trên Firebase Emulator/Production, ImgBB, Gemini, VAI và ngrok.
- Đánh giá UI/UX được thực hiện dựa trên cấu trúc HTML/DOM/CSS/JS; chưa chụp màn hình kiểm thử chéo trình duyệt (Safari iOS, Android WebView, Firefox, Chrome).

---

## 2. Tổng quan số lượng phát hiện

| Mức độ | Bảo mật (`SEC`) | Lỗi chức năng (`BUG`) | Kỹ thuật/Hiệu năng (`TECH`) | UX/UI/A11y (`UX`) | Sản phẩm/Thực tế (`PROD`) | Tổng |
|---|---:|---:|---:|---:|---:|---:|
| **Nghiêm trọng (Critical)** | 3 | 3 | 0 | 0 | 2 | **8** |
| **Cao (High)** | 5 | 6 | 3 | 2 | 4 | **20** |
| **Trung bình (Medium)** | 4 | 5 | 6 | 5 | 4 | **24** |
| **Thấp / Cải thiện (Low/Info)** | 3 | 2 | 4 | 5 | 3 | **17** |
| **Tổng cộng** | **15** | **16** | **13** | **12** | **13** | **69** |

---

## 3. PHẦN A — BẢO MẬT & QUYỀN RIÊNG TƯ (`SEC-*`)

### `SEC-01` · CRITICAL · Rò rỉ toàn bộ dữ liệu cá nhân (PII) của người dùng (bao gồm học sinh nhỏ tuổi)
- **Vị trí:** `firebase/firestore.rules` (dòng 79–80), `frontend/assets/js/pages/community.js` (dòng 1400)
- **Hiện trạng:** Rule `match /users/{userId} { allow read: if signedIn(); }` cho phép **bất kỳ tài khoản nào đã đăng nhập** (kể cả tài khoản email giả chưa xác minh) đọc **toàn bộ document** của mọi người dùng khác trong collection `users`: `email`, `displayName`, `photoURL`, `xp`, `coins`, `ownedItems`, `savedProjects`, `classes`, `personality`, `dailyRewards`... Nguyên nhân gốc là bảng xếp hạng cộng đồng (`initLeaderboard`) query trực tiếp collection `users` từ trình duyệt.
- **Rủi ro / Nguy hại:** Vi phạm nghiêm trọng quyền riêng tư trẻ em (đối tượng 6–15 tuổi) và **Nghị định 13/2023/NĐ-CP** về bảo vệ dữ liệu cá nhân. Kẻ xấu chỉ cần đăng ký 1 tài khoản là có thể thu thập toàn bộ danh sách email học sinh/giáo viên để spam, phishing hoặc lừa đảo.
- **Phương án khắc phục:**
  1. Đổi rule thành `allow read: if isAdmin() || isSelf(userId);`.
  2. Tách bảng xếp hạng sang collection công khai chỉ chứa trường không nhạy cảm (vd: `leaderboard/{uid}` gồm `displayName`, `avatarUrl`, `xp`) do backend cập nhật, hoặc tạo endpoint `GET /api/leaderboard` trên backend.

### `SEC-02` · CRITICAL · Không kiểm duyệt trước & cho phép client tự gán `status: "approved"`
- **Vị trí:** `firebase/firestore.rules` (dòng 57–65, 104–119), `frontend/assets/js/pages/community.js` (dòng 110, 757), `frontend/assets/js/pages/detect.js` (dòng 307)
- **Hiện trạng:**
  - `isValidNewPost()` trong `firestore.rules` chặn `is_verified`, `type == 'system'`, `likes`, `executions`, `created_at` nhưng **KHÔNG chặn `status`, `approved_by`, `rejected_by` khi tạo mới (`create`)**.
  - Cả `submitQuickPost` và `submitProject` từ client đều ghi thẳng `status: "approved"`.
  - Rule `allow read: if true;` trên `posts` và `projects` cho phép cả khách chưa đăng nhập đọc bài `pending` và `rejected`.
  - Frontend (`detect.js`, `community.js`) chỉ lọc `status !== 'rejected'`, tức bài **`pending` (chưa duyệt)** vẫn hiển thị công khai!
- **Rủi ro / Nguy hại:** Trong nền tảng cho trẻ em 6–15 tuổi, bất kỳ ai cũng có thể đăng nội dung độc hại, phản cảm, ảnh nhạy cảm, lừa đảo hoặc hướng dẫn nguy hiểm (đốt cháy, chế tạo độc hại) và nội dung đó **lên thẳng trang Cộng đồng & Gợi ý Tái chế ngay lập tức**, hoàn toàn vô hiệu hóa quy trình duyệt bài của Admin.
- **Phương án khắc phục:**
  1. Trong `firestore.rules`, bắt buộc bài của user thường khi tạo phải có `d.get('status', 'pending') == 'pending'` và không chứa `approved_by`, `rejected_by`, `approved_at`, `rejected_at`.
  2. Đổi rule đọc thành: `allow read: if isAdmin() || resource.data.status == 'approved' || (signedIn() && resource.data.author_id == request.auth.uid);`.
  3. Frontend `detect.js` và `community.js` phải lọc `where('status', '==', 'approved')` (như `lesson.js` dòng 1179 đang làm đúng).

### `SEC-03` · CRITICAL · Proxy AI mở `/api/ai/generate` không kiểm soát nội dung/chi phí
- **Vị trí:** `backend/gemini_ai.py` (dòng 184–201), `frontend/assets/js/pages/lesson.js` (dòng 303–305, 416–419)
- **Hiện trạng:** Endpoint `POST /api/ai/generate` nhận **bất kỳ `prompt` thô nào** (tối đa **60.000 ký tự**) và `image_base64` (tối đa **12 MB**) từ mọi tài khoản đã đăng nhập rồi gửi thẳng lên `gemini-3-flash-preview` và trả về text gốc. Ngoài ra còn `retries=2` (1 request có thể tốn gấp đôi lượt gọi) và **không kiểm tra định dạng/tính hợp lệ của base64 ảnh** (cứng `image/jpeg`).
- **Rủi ro / Nguy hại:** Bất kỳ người dùng nào cũng có thể lợi dụng server làm **proxy Gemini miễn phí** để chạy tác vụ ngoài phạm vi giáo dục (code, dịch thuật, viết lách, prompt độc hại/NSFW), **đốt sạch ngân sách/quota Gemini API** của nhóm, khiến tính năng chính (giáo án, kiểm tra ảnh rác) sập toàn hệ thống.
- **Phương án khắc phục:**
  1. **Loại bỏ hoàn toàn** endpoint generic `/api/ai/generate`. Thay bằng 2 endpoint chuyên biệt có schema chặt (giống `/api/ai/lesson`):
     - `POST /api/ai/worksheet` (tạo phiếu bài tập từ tham số bài học có cấu trúc).
     - `POST /api/ai/grade` (nhận `UploadFile` ảnh hợp lệ + ngữ cảnh bài học, giới hạn kích thước & quota riêng).
  2. Giới hạn `retries` hợp lý và đặt budget cap toàn hệ thống theo giờ/ngày cho từng nhóm endpoint AI.

### `SEC-04` · HIGH · Giả mạo header `X-Forwarded-For` để vượt giới hạn 5 lượt quét & đốt ngân sách Gemini
- **Vị trí:** `backend/detect.py` (dòng 232–249, 268–269), `chay-backend.bat` (dòng 91)
- **Hiện trạng:** `ip = (request.headers.get("x-forwarded-for") or ...).split(",")[0].strip()` tin tưởng mù quáng vào `X-Forwarded-For` từ client, trong khi `uvicorn` không cấu hình `--proxy-headers` / `--forwarded-allow-ips`. Đồng thời dict `_guest_scans` lưu trong RAM **không bao giờ dọn dẹp key cũ**.
- **Rủi ro / Nguy hại:**
  1. Kẻ tấn công chỉ cần đổi `X-Forwarded-For` ngẫu nhiên mỗi request để quét **vô hạn lần không cần đăng nhập**, đồng thời **vét cạn ngân sách `GEMINI_VERIFY_PER_HOUR` (400 lượt/giờ)** của toàn hệ thống.
  2. Tấn công **tràn RAM (OOM DoS)** do `_guest_scans` phình to vô hạn theo mỗi IP giả gửi lên.
- **Phương án khắc phục:**
  1. Chỉ đọc IP thật từ reverse proxy tin cậy (khi chạy sau ngrok/Cloudflare Tunnel/Render dùng `CF-Connecting-IP` hoặc cấu hình `--forwarded-allow-ips` chỉ trỏ proxy nội bộ, không lấy phần tử đầu tiên của `X-Forwarded-For` chưa xác thực).
  2. Thêm giới hạn dung lượng (LRU/TTL cleanup mỗi ngày) cho `_guest_scans`, hoặc chuyển sang Redis/Upstash/Firestore.
  3. Cân nhắc thêm Cloudflare Turnstile cho khách chưa đăng nhập khi gọi `/predict`.

### `SEC-05` · HIGH · Không xác minh email khi đăng ký (Email/Password)
- **Vị trí:** `frontend/assets/js/pages/login.js` (dòng 84–88), `backend/firebase_auth.py` (dòng 62–71)
- **Hiện trạng:** Cho phép đăng ký tài khoản bằng `createUserWithEmailAndPassword` mà **không gọi `sendEmailVerification`**, và backend `require_user` không kiểm tra `email_verified`.
- **Rủi ro / Nguy hại:** Tạo hàng loạt tài khoản ảo trong vài giây để spam cộng đồng, farm Green Coin, vượt giới hạn AI theo tài khoản (40 lượt/giờ/uid) và mạo danh email người khác (ví dụ đăng ký bằng email nhà trường/giáo viên khác).
- **Phương án khắc phục:** Gửi email xác minh khi đăng ký và kiểm tra `email_verified` trước khi cho phép đăng bài, gọi AI, tạo lớp học hoặc nhận thưởng (vẫn cho phép tài khoản mới xem hướng dẫn).

### `SEC-06` · HIGH · Lộ toàn bộ lỗi kỹ thuật nội bộ từ API Gemini ra trình duyệt
- **Vị trí:** `backend/gemini_ai.py` (dòng 90, 200), `backend/idea_studio.py` (dòng 77), `backend/lesson_plan.py` (dòng 226, 300)
- **Hiện trạng:** Khi gọi Gemini lỗi, `last_error = f"HTTP {r.status_code}: {r.text[:200]}"` được ném thẳng ra HTTP 502 `detail` trả cho client.
- **Rủi ro / Nguy hại:** Làm lộ thông tin nội bộ như tên model, quota, project ID, trạng thái key/billing, giúp kẻ tấn công thăm dò cấu hình server.
- **Phương án khắc phục:** Ghi chi tiết `last_error` vào log phía server (có cấu trúc, che thông tin nhạy cảm), còn response trả về cho client chỉ dùng thông báo thân thiện (vd: *"AI đang quá tải, vui lòng thử lại sau ít phút."*).

### `SEC-07` · HIGH · Thiếu toàn bộ HTTP Security Headers trên Cloudflare Pages
- **Vị trí:** `frontend/_headers` (dòng 1–14)
- **Hiện trạng:** File `_headers` chỉ cấu hình `Cache-Control`, hoàn toàn thiếu các header bảo mật nền tảng.
- **Rủi ro / Nguy hại:** Tăng nguy cơ clickjacking (nhúng web vào iframe lừa đảo), MIME-sniffing, rò rỉ referrer chứa query params/token, và khó giảm thiểu thiệt hại khi có XSS từ CDN hoặc nội dung bên thứ ba.
- **Phương án khắc phục:** Bổ sung tối thiểu các header sau vào `frontend/_headers`:
  ```text
  /*
    X-Content-Type-Options: nosniff
    X-Frame-Options: DENY
    Referrer-Policy: strict-origin-when-cross-origin
    Permissions-Policy: camera=(self), microphone=(), geolocation=()
    Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
    Content-Security-Policy: ... (thiết lập sau khi bỏ Tailwind Play CDN và inline onclick)
  ```

### `SEC-08` · HIGH · Dữ liệu ảnh bài làm học sinh gửi lên AI & lưu base64 không kiểm soát quyền riêng tư
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 962–998), `frontend/assets/js/pages/lesson-projects.js` (dòng 62)
- **Hiện trạng:** Ảnh bài làm của học sinh (có thể chứa họ tên, lớp, trường, khuôn mặt vô tình lọt khung hình) được gửi trực tiếp lên Gemini API mà **không có thông báo xin phép/nhắc giáo viên che thông tin định danh** và không có cơ chế xóa sau khi chấm.
- **Rủi ro / Nguy hại:** Rủi ro pháp lý và đạo đức nghiêm trọng về bảo vệ dữ liệu cá nhân trẻ em (Nghị định 13/2023/NĐ-CP) khi đẩy dữ liệu nhạy cảm của học sinh ra dịch vụ AI bên thứ ba mà phụ huynh/nhà trường không được thông báo.
- **Phương án khắc phục:** Thêm cảnh báo bắt buộc trước khi tải ảnh ("Vui lòng che tên học sinh và khuôn mặt trước khi tải ảnh"), lưu ảnh trên storage có vòng đời tự xóa (TTL) thay vì base64 trong Firestore, và công bố rõ trong Chính sách bảo mật nhà cung cấp AI xử lý dữ liệu.

### `SEC-09` · MEDIUM · Thiếu Subresource Integrity (SRI) & dùng CDN script không ghim phiên bản
- **Vị trí:** Tất cả các file `*.html`, đặc biệt `frontend/lesson/index.html` (dòng 20, 26), `frontend/detect/index.html` (dòng 12)
- **Hiện trạng:** Không có bất kỳ thẻ `<script>` / `<link>` bên ngoài nào dùng `integrity="sha384-..." crossorigin="anonymous"`. Nghiêm trọng hơn, `lesson/index.html` nạp **`marked.min.js` không ghim phiên bản** (và **không hề được sử dụng ở đâu trong toàn bộ repo**!), `mathjax@3` không ghim bản patch, và `detect/index.html` chạy **Tailwind Play CDN** (`cdn.tailwindcss.com`) trên production.
- **Rủi ro / Nguy hại:** Rủi ro tấn công chuỗi cung ứng (supply-chain attack) nếu CDN/gói npm bị chiếm quyền; Tailwind Play CDN còn làm chậm tải trang, gây giật giao diện (FOUC) và chặn triển khai CSP chặt.
- **Phương án khắc phục:** Gỡ `marked.min.js` thừa; build Tailwind thành CSS tĩnh; ghim phiên bản chính xác cho mọi thư viện CDN và bổ sung thuộc tính `integrity` + `crossorigin="anonymous"`.

### `SEC-10` · MEDIUM · `ALLOWED_ORIGINS` mặc định là `*` (wildcard) & `localStorage.AI4G_API` cho phép chuyển hướng token
- **Vị trí:** `backend/config.py` (dòng 61), `frontend/assets/js/core/config.js` (dòng 41–44)
- **Hiện trạng:** Nếu quên đặt biến môi trường `ALLOWED_ORIGINS`, backend mặc định cho phép mọi origin (`*`). Ở frontend, `localStorage.getItem("AI4G_API")` cho phép ghi đè địa chỉ API mà không giới hạn host → nếu bị XSS hoặc cài extension độc hại, mọi **Firebase ID Token** (`Authorization: Bearer ...`) sẽ bị gửi thẳng tới máy chủ của kẻ tấn công.
- **Rủi ro / Nguy hại:** Chiếm đoạt phiên đăng nhập (token theft) nếu attacker ghi được `AI4G_API` vào `localStorage`; mở rộng bề mặt CORS nếu deploy thiếu env.
- **Phương án khắc phục:**
  1. Trong `backend/config.py`, đổi mặc định `ALLOWED_ORIGINS` thành danh sách rỗng `[]` (chỉ tin `ALLOWED_ORIGIN_REGEX` hoặc giá trị cấu hình rõ ràng).
  2. Trong `frontend/assets/js/core/config.js`, chỉ cho phép override `AI4G_API` khi đang ở `localhost`/`127.0.0.1` (môi trường dev).

### `SEC-11` · MEDIUM · Các lỗ hổng escape / injection nhỏ ở frontend (`onclick`, `style`, `innerHTML`, `referrer`)
- **Vị trí:**
  - `frontend/assets/js/pages/community.js` (dòng 450, 454, 457, 1260): nội suy `${safeId}` (HTML-escaped) vào **chuỗi JS trong `onclick="..."`** — trình duyệt decode `&#39;` trước khi parse JS nên không an toàn tuyệt đối nếu ID chứa `'`/`\`.
  - `frontend/assets/js/pages/community.js` (dòng 1142, 1368): nội suy `d.coverPhotoURL` / `imageUrl` trực tiếp vào CSS `backgroundImage = \`url('${imageUrl}')\`` (dòng 1368 không escape hay qua `safeUrl`).
  - `frontend/assets/js/pages/community.js` (dòng 1280): `error.message` chèn thẳng vào `innerHTML`.
  - `frontend/assets/js/core/loading.js` (dòng 115, 132): `options.message` / `text` chèn thẳng vào `innerHTML` không qua escape.
  - `frontend/assets/js/pages/flashcards.js` (dòng 20): `$("backLink").href = document.referrer;` không kiểm tra cùng origin (`AI4G.sameOriginPath`).
- **Rủi ro / Nguy hại:** Bề mặt XSS/CSS injection và open-redirect phishing bounce khi nhấp nút quay lại từ trang ngoài.
- **Phương án khắc phục:** Thay toàn bộ inline `onclick` bằng `data-*` + `addEventListener` (giống `detect.js` và `admin.js` đã làm tốt); escape toàn bộ chuỗi trước khi đưa vào `innerHTML` hoặc dùng `textContent`; lọc `document.referrer` bằng `AI4G.sameOriginPath(document.referrer, "../index.html")`.

### `SEC-12` · MEDIUM · `clean_svg` bằng Regex trong Xưởng ý tưởng dễ bị bypass
- **Vị trí:** `backend/idea_studio.py` (dòng 19–31)
- **Hiện trạng:** Hàm `clean_svg` lọc thẻ nguy hiểm (`script`, `foreignObject`, `iframe`, `image`, `use`, `a`) và thuộc tính `on*` bằng biểu thức chính quy (regex). Regex bỏ sót nhiều vector SVG như `<animate>`, `<set>`, `<feImage>`, `<style>@import</style>`, thẻ lồng nhau `<scr<script>ipt>`, hoặc `<script>` không có thẻ đóng chuẩn.
- **Rủi ro / Nguy hại:** Hiện tại frontend vẽ SVG qua `data:image/svg+xml` vào `<img>`/`canvas` (an toàn tương đối), nhưng nếu sau này hiển thị SVG trực tiếp vào DOM hoặc người dùng tải file SVG về mở trên trình duyệt sẽ dẫn tới **Stored XSS**.
- **Phương án khắc phục:** Parse & whitelist bằng thư viện XML/HTML chuyên dụng (như `defusedxml` + whitelist thẻ/thuộc tính SVG an toàn) thay vì regex blacklist; đặt `Content-Security-Policy: sandbox` nếu phục vụ SVG trực tiếp.

### `SEC-13` · LOW · Kiểm tra MIME ảnh ở `/predict` chỉ tin header client, không kiểm tra `img.format`
- **Vị trí:** `backend/detect.py` (dòng 255–266)
- **Hiện trạng:** Chỉ kiểm tra `file.content_type in {"image/jpeg", "image/png", "image/webp"}` (client có thể giả mạo) rồi mở bằng `Image.open` (PIL vẫn giải mã GIF, BMP, TIFF, ICO...).
- **Rủi ro / Nguy hại:** Cho phép gửi định dạng ảnh lạ không mong muốn nhằm dò lỗi bộ giải mã ảnh (Pillow CVEs).
- **Phương án khắc phục:** Sau `Image.open(io.BytesIO(raw))`, kiểm tra thêm `if img.format not in {"JPEG", "PNG", "WEBP"}: raise HTTPException(400, ...)` và gọi `img.verify()` trước khi decode.

### `SEC-14` · LOW · Không thu hồi token (`check_revoked=True`) và thiếu kiểm tra `emailVerified` ở UI admin
- **Vị trí:** `backend/firebase_auth.py` (dòng 65), `frontend/assets/js/pages/admin.js` (dòng 59, 83), `frontend/assets/js/pages/community.js` (dòng 738)
- **Hiện trạng:**
  - `auth.verify_id_token` không bật `check_revoked=True` (token của tài khoản bị khóa/đăng xuất cưỡng bức vẫn hợp lệ tối đa 1 giờ).
  - UI admin & cộng đồng kiểm tra `ADMIN_EMAILS.includes(user.email)` mà thiếu `&& user.emailVerified` (dù `firestore.rules` đã chặn đúng ở server).
- **Rủi ro / Nguy hại:** Khó thu hồi quyền ngay lập tức khi có sự cố tài khoản; giao diện có thể hiển thị nhầm cờ admin với email chưa xác minh (dù không ghi được dữ liệu hệ thống).
- **Phương án khắc phục:** Bổ sung `&& user.emailVerified` ở frontend; bật `check_revoked=True` cho các thao tác nhạy cảm trên backend.

### `SEC-15` · INFO · Hardcode email admin công khai trong repo & `config.js`
- **Vị trí:** `firebase/firestore.rules` (dòng 26), `frontend/assets/js/core/config.js` (dòng 31)
- **Hiện trạng:** Email cá nhân `doducquyetlop5a@gmail.com` được ghi cứng trực tiếp trong code frontend công khai và rules.
- **Rủi ro / Nguy hại:** Trở thành mục tiêu phishing/tấn công dò mật khẩu trực tiếp nhắm vào tài khoản quản trị duy nhất.
- **Phương án khắc phục:** Chuyển phân quyền admin sang **Firebase Custom Claims** (`request.auth.token.admin == true`) và kiểm tra claim trên cả `firestore.rules` lẫn backend/frontend.

---

## 4. PHẦN B — LỖI CHỨC NĂNG & KỸ THUẬT NGHIÊM TRỌNG (`BUG-*`)

### `BUG-01` · CRITICAL · Toàn bộ tính năng upload ảnh & đăng bài/dự án ĐANG HỎNG hoàn toàn
- **Vị trí:** `frontend/assets/js/core/config.js` (dòng 34), `frontend/assets/js/pages/community.js` (dòng 101, 351, 709, 1356), `frontend/assets/js/pages/admin.js` (dòng 1111, 1200)
- **Hiện trạng:** `imgbbApiKey: ""` bị để trống. Trong khi đó:
  - `submitQuickPost` **bắt buộc** có ảnh.
  - `submitProject` (cả Cộng đồng và Admin) **bắt buộc** có ảnh bìa.
  - `uploadCoverPhoto` phụ thuộc ImgBB.
  - `uploadImageToImgBB` vẫn gọi `https://api.imgbb.com/1/upload?key=` khi key rỗng, nhận lỗi API rồi báo sai cho người dùng: *"Không thể tải ảnh lên. Vui lòng kiểm tra mạng."*
  - Đáng chú ý: `README.md` lại hướng dẫn điền `imgbbApiKey` vào file frontend công khai (`config.js`) — nếu điền key thật vào đó sẽ **lộ API key ImgBB** cho toàn thế giới lạm dụng!
- **Rủi ro / Nguy hại:** Tê liệt 100% tính năng chia sẻ cộng đồng, đăng dự án mới, đổi ảnh bìa và thêm dự án hệ thống của admin ngay khi chạy dự án. Nếu điền key vào frontend thì bị cướp quota ImgBB.
- **Phương án khắc phục:** Chuyển việc upload ảnh sang **Firebase Storage** (có rule xác thực kích thước/MIME và phân quyền theo `uid`) hoặc tạo endpoint upload trên backend (nơi giữ bí mật key Cloudinary/S3/R2/ImgBB).

### `BUG-02` · CRITICAL · Backend sản xuất chạy qua ngrok trên máy tính cá nhân
- **Vị trí:** `frontend/assets/js/core/config.js` (dòng 17), `chay-backend.bat` (dòng 13, 91)
- **Hiện trạng:** Production frontend `ai4greenn.pages.dev` trỏ thẳng về `https://illusive-synopses-negotiate.ngrok-free.dev` — một đường hầm ngrok nối về máy tính cá nhân.
- **Rủi ro / Nguy hại:** Khi tắt máy/mất mạng/ngủ máy/đổi IP, **toàn bộ ứng dụng web sống bị liệt** (quét rác, đăng nhập nhận thưởng, cửa hàng mascot, MBTI, soạn giáo án, lớp học, xưởng ý tưởng đều báo lỗi kết nối). Đồng thời gói ngrok miễn phí có giới hạn băng thông/request và rủi ro bảo mật khi mở trực tiếp cổng máy cá nhân ra internet.
- **Phương án khắc phục:** Đóng gói backend bằng `Dockerfile` và deploy lên cloud hosting ổn định (Cloud Run / Railway / Render / Hugging Face Spaces / VPS có reverse proxy HTTPS), bật health check và giám sát uptime.

### `BUG-03` · CRITICAL · Mất toàn bộ giáo án/bài chấm khi vượt giới hạn 1 MB của Firestore
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 940, 996), `frontend/assets/js/pages/lesson-projects.js` (dòng 62)
- **Hiện trạng:** Mỗi lần chấm bài học sinh bằng AI, `currentThumbDataUrl` (ảnh JPEG 360px mã hóa **base64 data URL**, khoảng 30–60 KB/ảnh) được nhét trực tiếp vào mảng `gradingResults` bên trong **cùng 1 document Firestore** `lesson_projects`.
- **Rủi ro / Nguy hại:** Firestore giới hạn cứng **1 MiB (1.048.576 byte) / document**. Một lớp học thực tế ở Việt Nam có **35–45 học sinh**; chỉ cần chấm tới học sinh thứ ~15–20 là lệnh lưu thất bại vĩnh viễn (`Document exceeds maximum allowed size`), khiến giáo viên **không thể lưu thêm bài chấm hay chỉnh sửa giáo án của cả bài học đó**.
- **Phương án khắc phục:** Lưu ảnh bài làm vào **Firebase Storage / Object Storage** và chỉ lưu đường dẫn tham chiếu trong Firestore; hoặc tách `gradingResults` thành subcollection `lesson_projects/{id}/gradings/{gradingId}`.

### `BUG-04` · HIGH · Lệch nghiêm trọng danh mục vật liệu giữa Backend YOLO/Gemini (31 nhãn) và Frontend (13 mã + 15 alias)
- **Vị trí:** `backend/detect.py` (dòng 28–63) ↔ `frontend/assets/js/core/config.js` (dòng 47–80)
- **Hiện trạng:** Kết quả kiểm tra tự động phát hiện **12 nhãn** mà backend `/predict` có thể trả về nhưng **không hề tồn tại** trong `MATERIALS` hay `MATERIAL_ALIASES` ở frontend:
  `glass_bottle`, `glass_jar`, `foam_cup`, `zipper_bag`, `cling_film`, `paper_plate`, `plastic_container_pp`, `plastic_container_pet`, `detergent_bottle`, `shampoo_bottle`, `battery`, `light_bulb`.
- **Rủi ro / Nguy hại:**
  - Người dùng quét thấy chai thủy tinh, hộp nhựa PP/PET, pin, bóng đèn... nhưng **không thể tự chọn thêm thủ công** ở Bước 2 (`manualMaterialSelect`).
  - Không có dự án nào khớp với các mã này → kết quả nhận diện xong vẫn không gợi ý được dự án.
  - Đặc biệt **nguy hiểm**: `battery` (pin — rác nguy hại hóa chất) và `light_bulb` (bóng đèn — có thể vỡ thủy tinh/chứa thủy ngân) **không có cảnh báo "Rác nguy hại — tuyệt đối không tự chế/tái chế tại nhà"** ở kết quả quét!
- **Phương án khắc phục:** Đồng bộ 1 nguồn chân lý (single source of truth) cho danh mục vật liệu (vd: endpoint `GET /api/materials` hoặc file JSON dùng chung). Riêng `battery`, `light_bulb`, `glass_bottle`, `glass_jar` phải gắn cờ phân loại nguy hại / cảnh báo an toàn rõ ràng thay vì đưa vào luồng DIY cho trẻ em.

### `BUG-05` · HIGH · Chức năng AI Quét rác KHÔNG xoay ảnh theo EXIF & vứt bỏ ảnh bounding-box từ backend
- **Vị trí:** `backend/detect.py` (dòng 173–184, 220), `frontend/assets/js/pages/detect.js` (dòng 149–163, 603–605)
- **Hiện trạng:**
  1. Backend `detect.py` không gọi `ImageOps.exif_transpose(img)` trước khi đưa vào YOLO (ảnh chụp dọc bằng điện thoại iPhone/Android thường lưu xoay ngang kèm metadata EXIF). Ở phía client `detect.js`, `compressImage` chỉ kiểm tra `w > maxWidth` mà **bỏ quên `h`**, đồng thời thiếu `img.onerror` và không kiểm tra `blob === null` (có thể treo Promise vô hạn hoặc crash với `new File([null])`).
  2. Backend tốn CPU vẽ bounding box rồi encode JPEG base64 trả về trong `data.image` (hàng trăm KB mỗi lần quét qua ngrok), nhưng **`detect.js` KHÔNG HỀ hiển thị `data.image`!**
- **Rủi ro / Nguy hại:** Giảm mạnh độ chính xác nhận diện khi học sinh chụp bằng điện thoại; lãng phí băng thông; học sinh không biết AI đã khoanh đúng/sai vật nào.
- **Phương án khắc phục:** Thêm `img = ImageOps.exif_transpose(img)` ở backend; sửa `compressImage` giới hạn cả `w` và `h`, xử lý `img.onerror` và kiểm tra `blob`; hiển thị `data.image` trong màn hình Bước 2 để người dùng đối chiếu trực quan.

### `BUG-06` · HIGH · Chức năng "Sửa giáo án" & "Sửa phiếu bài tập" báo "Đã lưu" giả nhưng mất sạch khi tải lại trang
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 610–615, 879–886)
- **Hiện trạng:** Khi bấm lưu chỉnh sửa (`editLessonBtn` hoặc `editWorksheetBtn`), code chỉ cập nhật object `currentProject` trong RAM rồi hiện toast *"Đã lưu chỉnh sửa"* / *"Đã lưu chỉnh sửa phiếu"*, **hoàn toàn KHÔNG gọi `saveToFirebase()`**!
- **Rủi ro / Nguy hại:** Giáo viên bỏ 15–30 phút chỉnh sửa giáo án cho chuẩn bài giảng, thấy thông báo "Đã lưu", tắt tab hoặc tải lại trang → **mất trắng toàn bộ công sức**.
- **Phương án khắc phục:** Gọi `await saveToFirebase(...)` ngay khi lưu chỉnh sửa (kèm trạng thái loading/lỗi thật) hoặc cảnh báo `beforeunload` nếu còn thay đổi chưa lưu lên đám mây.

### `BUG-07` · HIGH · `lesson.js` ghi đè dữ liệu vật liệu của giáo viên bằng dữ liệu giả khi YOLO lỗi
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 467–480)
- **Hiện trạng:** Khi tải ảnh vật liệu ở Bước 2 trang Giáo án bị lỗi (mất mạng, ảnh >10MB do không nén trước, không thấy vật thể), khối `catch` **tự động ghi đè `$('materials').value = "Chai nhựa, Bìa carton, Vỏ lon"`**.
- **Rủi ro / Nguy hại:** Xóa sạch vật liệu thật giáo viên vừa gõ tay và gây nhầm lẫn nghiêm trọng nếu giáo viên không để ý, dẫn tới AI soạn giáo án sai hoàn toàn vật liệu của lớp học.
- **Phương án khắc phục:** Tuyệt đối không ghi đè dữ liệu thật của người dùng bằng mock data khi lỗi; giữ nguyên giá trị ô nhập cũ và hiện thông báo lỗi rõ ràng. Bổ sung nén ảnh trước khi gọi `/predict/`.

### `BUG-08` · HIGH · `addAnotherStudent()` không xóa biến ảnh cũ → dễ chấm nhầm bài học sinh trước
- **Vị trí:** `frontend/assets/js/pages/lesson-projects.js` (dòng 578–588) & `frontend/assets/js/pages/lesson.js` (dòng 897–898, 956)
- **Hiện trạng:** `addAnotherStudent()` xóa preview và tắt nút `gradeBtn`, nhưng **quên reset `currentBase64Img = null` và `currentThumbDataUrl = ''`**. Ngoài ra ở `lesson.js` dòng 1011, khi chấm bài mà chưa tạo giáo án (`currentProject.title` rỗng), kết quả chấm **âm thầm không được lưu lên Firestore** dù vẫn hiện toast *"Chấm bài thành công!"*.
- **Rủi ro / Nguy hại:** Rủi ro nhầm lẫn bài làm/nhận xét giữa hai học sinh nếu trạng thái nút được kích hoạt lại hoặc xảy ra lỗi đọc ảnh mới; giáo viên tưởng kết quả chấm đã lưu nhưng F5 là mất hết.
- **Phương án khắc phục:** Reset cả `currentBase64Img = null; currentThumbDataUrl = '';` (chuyển sang namespace `currentProject` hoặc hàm reset chung) và tự sinh tiêu đề mặc định nếu giáo viên chấm bài ngay mà chưa đặt tên bài học.

### `BUG-09` · HIGH · Lỗi giới hạn truy vấn Firestore (`limit(50)` không `orderBy`) làm biến mất bài viết mới nhất
- **Vị trí:** `frontend/assets/js/pages/community.js` (dòng 205, 232, 373–374), `frontend/assets/js/pages/detect.js` (dòng 301)
- **Hiện trạng:** Các trang Cộng đồng, Khám phá (bao gồm tab "Trending"!) và Tái chế đều dùng `limit(50)` hoặc `limit(100)` **mà KHÔNG có `orderBy`**, sau đó mới sort bằng JavaScript.
- **Rủi ro / Nguy hại:** Khi dữ liệu vượt 50 bài viết / 100 dự án, Firestore trả về 50 document bất kỳ theo ID ngẫu nhiên → **bài viết mới vừa đăng biến mất khỏi feed**, tab Trending không hiển thị đúng bài nhiều tim nhất, và tính năng gợi ý bỏ sót các dự án mới!
- **Phương án khắc phục:** Thống nhất kiểu `created_at` (xem `TECH-01`), dùng `orderBy('created_at', 'desc')` (hoặc `orderBy('like_count', 'desc')`) kết hợp phân trang `startAfter` ("Xem thêm").

### `BUG-10` · MEDIUM · Hai `paste` listener xung đột nhau khi dán ảnh ở trang Tạo dự án
- **Vị trí:** `frontend/assets/js/pages/community.js` (dòng 628–669 và dòng 1580–1615)
- **Hiện trạng:** Có 2 listener `document.addEventListener('paste', ...)` hoạt động đồng thời. Khi con trỏ đang ở ô Tên/Mô tả (ngoài vùng các bước) và người dùng nhấn `Ctrl+V` để dán ảnh bìa, **cả hai listener đều chạy**: ảnh bị dán vào **cả ảnh bìa lẫn bước cuối cùng**! Ngoài ra, `displayThumbnailPreview` không kiểm tra giới hạn 5 MB (khác với `quickPost` và ảnh từng bước).
- **Rủi ro / Nguy hại:** Dữ liệu dự án bị lặp ảnh ngoài ý muốn, tăng số lượng upload thừa và có thể khiến người dùng đăng nhầm ảnh bìa thành ảnh minh họa bước thực hành.
- **Phương án khắc phục:** Hợp nhất thành **1 listener `paste` duy nhất** phân luồng rõ ràng (nếu focus trong `.project-step` → dán cho bước đó; ngược lại → dán cho ảnh bìa). Bổ sung kiểm tra định dạng & dung lượng ≤ 5 MB cho ảnh bìa.

### `BUG-11` · MEDIUM · Tìm kiếm & lọc trạng thái trong trang Admin ghi đè lẫn nhau
- **Vị trí:** `frontend/assets/js/pages/admin.js` (dòng 591–606, 768–783)
- **Hiện trạng:** Sự kiện `input` của ô tìm kiếm và sự kiện `change` của bộ lọc trạng thái đều tự đặt `row.style.display` độc lập mà không kiểm tra điều kiện của bộ lọc kia.
- **Rủi ro / Nguy hại:** Admin lọc "Chờ duyệt" rồi gõ từ khóa tìm kiếm → các bài "Đã duyệt" và "Từ chối" hiện lại hết, dễ bấm duyệt/từ chối/xóa nhầm bài!
- **Phương án khắc phục:** Viết một hàm `applyTableFilters(tbodyId, searchVal, statusVal)` kiểm tra đồng thời cả từ khóa và trạng thái.

### `BUG-12` · MEDIUM · Số lượng vật liệu & thời gian dự án chấp nhận số âm
- **Vị trí:** `frontend/assets/js/pages/detect.js` (dòng 637), `frontend/assets/js/pages/community.js` (dòng 687), `frontend/assets/js/pages/admin.js` (dòng 1073)
- **Hiện trạng:**
  - `detect.js`: `q = parseInt(dom.inputs.manualQty.value) || 1` — nhập `-5` là truthy nên trừ ngược làm số lượng vật liệu thành âm!
  - `community.js` & `admin.js`: `time_minutes` không kiểm tra `>= 1`, có thể lưu thời gian âm (`-10 phút`).
  - `lesson/index.html` (dòng 185): đặt `max="120"` trong khi backend `lesson_plan.py` (dòng 76–77) hỗ trợ đến `300 phút` (6 tiết) → giáo viên không tạo được bài 3–6 tiết. Đồng thời không kiểm tra `min="15"` ở client trước khi gửi.
- **Rủi ro / Nguy hại:** Sai lệch dữ liệu gợi ý dự án, hiển thị vô nghĩa trên UI và chặn nhầm luồng tạo giáo án nhiều tiết.
- **Phương án khắc phục:** Ép `Math.max(1, parseInt(..., 10) || 1)` ở mọi input số lượng/thời gian và đồng bộ `duration` HTML `min="15" max="300"` khớp schema backend.

### `BUG-13` · MEDIUM · `classes.js` báo "Đã chép mã lớp" ngay cả khi copy thất bại; không cho rời lớp
- **Vị trí:** `frontend/assets/js/pages/classes.js` (dòng 57–60), `frontend/assets/js/pages/settings.js` (dòng 33), `backend/classes.py` (dòng 28, 83–122)
- **Hiện trạng:**
  - `navigator.clipboard.writeText(...).catch(() => {}); return AI4G.toast.success("Đã chép mã lớp", ...)` nuốt lỗi và vẫn báo thành công giả.
  - Không có API hay nút **"Rời lớp"** cho học sinh nhập nhầm mã lớp.
  - `JoinBody.code` kiểm tra `min_length=6, max_length=6` trước khi `.strip()`, nên học sinh copy dư khoảng trắng (`" K7M2QX "`) bị trả lỗi 422 khó hiểu.
- **Rủi ro / Nguy hại:** Gây nhầm lẫn khi gửi mã lớp; học sinh vào nhầm lớp bị kẹt vĩnh viễn và lộ tiến độ cho người lạ cho tới khi người đó tự xóa.
- **Phương án khắc phục:** Chỉ báo thành công khi `writeText` resolve (fallback select/prompt khi lỗi); thêm `POST /api/classes/{class_id}/leave` + nút "Rời lớp" trong `/cai-dat/`; thêm `@field_validator` strip khoảng trắng cho `JoinBody.code`.

### `BUG-14` · MEDIUM · Xuất file Word ở trang Giáo án có 2 cơ chế khác nhau & mất dấu tiếng Việt
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 752–756, 1045, 1066–1109)
- **Hiện trạng:**
  - Phiếu bài tập dùng `htmlDocx.asBlob(...)` (không kiểm tra thư viện đã tải chưa, không `revokeObjectURL`) và **xóa sạch dấu tiếng Việt** trong tên file bằng `.replace(/[^a-zA-Z0-9]/g, '_')` (vd: *"Xe bóng bay từ chai nhựa"* → `Phieu_BT_Xe_b_ng_bay_t__chai_nh_a.docx`).
  - Giáo án lại xuất file **HTML giả đuôi `.doc`** (`application/vnd.ms-word`) → Microsoft Word hiện cảnh báo *"file format and extension don't match"*, và không kèm phần Đáp án GV.
- **Rủi ro / Nguy hại:** Trải nghiệm giáo viên thiếu chuyên nghiệp; nhiều giáo viên tưởng file lỗi/dính virus không dám mở.
- **Phương án khắc phục:** Thống nhất xuất `.docx` chuẩn (hoặc server-side `python-docx`), tạo hàm chuẩn hóa tên file tiếng Việt (`normalize('NFD')` bỏ dấu sạch trước khi replace) và luôn `URL.revokeObjectURL`.

### `BUG-15` · LOW · Race condition nhỏ trong quiz tính cách & lỗi vặt UI
- **Vị trí:** `frontend/assets/js/pages/profile.js` (dòng 356, 368, 427–428), `frontend/assets/js/pages/detect.js` (dòng 224–230, 372, 478, 484, 596), `frontend/assets/js/pages/login.js` (dòng 103–114), `frontend/assets/js/pages/kit3d.js` (dòng 17–20, 829, 861)
- **Chi tiết:**
  - `profile.js`: Bấm nhanh 2 lần vào đáp án quiz trong khoảng delay 160ms sẽ tăng `quiz.index` 2 lần (bỏ sót câu hoặc văng lỗi index ngoài mảng). Nút `data-persona-look` thiếu `try/catch`.
  - `detect.js`: `removeMaterial` quên `delete state.materialLabels[key]`; dead code `data.error === "SAFETY_BLOCKED"`; thiếu null guard cho `catalog.RISKS[r]` và `catalog.TOOLS[t]`; `BUY_NEW_ITEMS` kiểm tra substring `"pin"`, `"dao"`, `"keo"` gây cảnh báo giả (vd `"kẹo"`, `"keo dán giấy"`, `"đạo cụ"`).
  - `login.js`: Nút Google không đặt `btn.disabled = true` khi đang mở popup → click đúp gây lỗi `auth/cancelled-popup-request`; hiển thị `error.message` thô thay vì thông báo tiếng Việt.
  - `kit3d.js`: `fetch(.../projects/${projectId})` thiếu `encodeURIComponent` và không kiểm tra `r.ok`; ném `Error` không bắt khi `id` không có 3D guide; để lộ debug global `window.__k3d` trên production.
- **Phương án khắc phục:** Bổ sung khóa `quiz.advancing`, null guards, `disabled = true`, `encodeURIComponent`, dọn dead code và debug globals.

### `BUG-16` · LOW · Lỗi xóa tài khoản không đồng bộ dữ liệu (Orphaned data) & Toast bị cắt ngang khi reload
- **Vị trí:** `frontend/assets/js/pages/admin.js` (dòng 406–418), `frontend/assets/js/pages/community.js` (dòng 1043–1044, 1091–1092), `frontend/assets/js/pages/lesson.js` (dòng 98–101), `backend/classes.py` (dòng 119–121)
- **Chi tiết:**
  - Admin bấm "Xóa người dùng" chỉ xóa doc `users/{uid}` trên Firestore, **không xóa tài khoản Firebase Auth** (user vẫn đăng nhập lại được), không xóa subcollection `reward_events`/`history`, không xóa bài viết/dự án và không rút `uid` khỏi `classes.members` (tạo dòng bóng ma `"Học sinh" 0 XP`).
  - Các nút Đăng xuất hiện toast `"Đã đăng xuất!"` rồi ngay lập tức gọi `window.location.reload()` / redirect nên toast chưa kịp đọc đã biến mất.
- **Phương án khắc phục:** Chuyển thao tác xóa user sang endpoint backend (Firebase Admin SDK `auth.delete_user`, batch xóa/ẩn dữ liệu liên quan và rút khỏi mọi lớp). Bỏ reload ngay hoặc dùng `sessionStorage` hiển thị toast sau khi chuyển trang.

---

## 5. PHẦN C — KIẾN TRÚC, HIỆU NĂNG, ĐỘ TIN CẬY (`TECH-*`)

### `TECH-01` · HIGH · Không đồng nhất schema `created_at` giữa Admin và Cộng đồng
- **Vị trí:** `frontend/assets/js/pages/admin.js` (dòng 1164) ↔ `frontend/assets/js/pages/community.js` (dòng 118, 759)
- **Hiện trạng:** `admin.js` lưu `created_at: Date.now()` (number ms), còn `community.js` lưu `serverTimestamp()` (Firestore Timestamp). Đồng thời `community.js` dòng 993 lưu `createdAt: Date.now()`, còn backend `firebase_auth.py` lưu `SERVER_TIMESTAMP`.
- **Rủi ro / Nguy hại:** Trong Firestore, `orderBy('created_at', 'desc')` **không so sánh đúng giữa kiểu Number và Timestamp** — các bài hệ thống của Admin và bài cộng đồng sẽ bị xếp sai thứ tự nghiêm trọng khi bật phân trang/sort server-side.
- **Phương án khắc phục:** Chuẩn hóa 100% trường thời gian về `serverTimestamp()` (và viết script migration một lần cho các document cũ).

### `TECH-02` · HIGH · Timeout không khớp giữa Frontend & Backend (worst case > 7,5 phút)
- **Vị trí:** `backend/vai.py` (dòng 18), `backend/lesson_plan.py` (dòng 244), `backend/gemini_ai.py` (dòng 54–55), `frontend/assets/js/core/api.js` (dòng 20), `frontend/assets/js/pages/lesson.js` (dòng 494)
- **Hiện trạng:** VAI `timeout=150s`; nếu lỗi sẽ fallback sang Gemini `timeout=150s` × `retries=2` → **request backend có thể treo tới ~450 giây (7,5 phút)**, trong khi frontend `api.js` timeout sau 120s, `lesson.js` timeout sau 180s, và Cloudflare/ngrok/Render thường ngắt kết nối sau 60–100s!
- **Rủi ro / Nguy hại:** Giáo viên nhận lỗi "timeout" dù backend vẫn âm thầm chạy tốn quota AI và tốn CPU/thread.
- **Phương án khắc phục:** Giảm timeout VAI xuống ~45–60s, Gemini ~60s (1 retry cho lỗi 429/5xx tạm thời), hoặc chuyển sang tác vụ nền (background job + polling/SSE) cho sinh giáo án.

### `TECH-03` · HIGH · N+1 reads & không transaction ở API Lớp học và Admin Dashboard
- **Vị trí:** `backend/classes.py` (dòng 39–46, 67–99, 119–121), `frontend/assets/js/pages/admin.js` (dòng 232–265, 320, 438, 617)
- **Hiện trạng:**
  - `GET /api/classes` gọi `get()` tuần tự cho từng học sinh (`10 lớp × 60 học sinh` = **lên tới ~600+ Firestore reads tuần tự** cho 1 lần mở trang!).
  - `POST /api/classes`, `POST /api/classes/join` không chạy trong transaction → race condition vượt `MAX_CLASSES`/`MAX_MEMBERS` hoặc trùng mã lớp.
  - `admin.js` tải **toàn bộ** `users`, `projects`, `posts` không phân trang, và `loadDashboard()` còn tải `projects` + `posts` **2 lần song song** (`loadStats` + `loadRecentActivity`).
- **Rủi ro / Nguy hại:** Chậm nghiêm trọng khi quy mô tăng (đúng bối cảnh 500+ GV / 10.000+ HS), đội chi phí Firestore billing và dễ gặp lỗi đồng thời.
- **Phương án khắc phục:** Dùng `db.get_all(...)` theo batch cho `_progress`; dùng Firestore transaction cho tạo/vào lớp; dùng `WriteBatch` khi xóa lớp; dùng `getCountFromServer` + phân trang `limit`/`startAfter` trên Admin và tái sử dụng snapshot giữa `loadStats` / `loadRecentActivity`.

### `TECH-04` · MEDIUM · Lỗi tiềm ẩn concurrency & `NotFound` không bắt trong `economy.py` và `gemini_ai.py`
- **Vị trí:** `backend/economy.py` (dòng 264–265, 278, 413–415), `backend/gemini_ai.py` (dòng 160–172)
- **Hiện trạng:**
  - `api_complete_project` kiểm tra `get_doc("projects", project_id)` bên ngoài transaction rồi mới gọi `txn.update(project_ref, ...)` bên trong — nếu dự án bị xóa đúng lúc đó sẽ văng `NotFound` (không bắt, trả 500).
  - Rate limiter `_calls` (unbounded dict theo `uid`) và `_verify_calls` (`deque`) dùng chung giữa async event loop (`detect.py`) và các sync threadpool (`lesson_plan.py`, `idea_studio.py`) **không có `threading.Lock`**.
- **Rủi ro / Nguy hại:** Race condition khi nhiều request cùng lúc; lỗi 500 hiếm gặp; bộ nhớ RAM tăng dần theo tổng số user đăng nhập.
- **Phương án khắc phục:** Đọc `project_ref.get(transaction=txn)` ngay trong transaction; bọc `_take` bằng `threading.Lock` và dọn entry rỗng/cũ định kỳ (hoặc dùng Redis).

### `TECH-05` · MEDIUM · `vai_json()` có thể làm hỏng JSON hợp lệ từ Viettel AI
- **Vị trí:** `backend/lesson_plan.py` (dòng 43–48)
- **Hiện trạng:** `if re.search(r"\\u[0-9a-fA-F]{4}", text)` loại bỏ mọi phản hồi có ký tự unicode escaped hợp lệ (vd: `\u2013` dấu gạch nối, `\u00a0` khoảng trắng). Đồng thời `.replace('\\"', '"')` có thể phá vỡ dấu ngoặc kép được escape hợp lệ bên trong nội dung giáo án tiếng Việt.
- **Rủi ro / Nguy hại:** Gây fallback sang Gemini không cần thiết (tăng độ trễ & chi phí).
- **Phương án khắc phục:** Thử `json.loads()` trực tiếp trước (Python tự giải mã `\uXXXX` thành UTF-8 đúng); chỉ áp dụng heuristic sửa chuỗi khi `json.loads()` thất bại.

### `TECH-06` · MEDIUM · `backend/requirements.txt` không ghim phiên bản & không có lockfile; `best.pt` 94,87 MB trong Git
- **Vị trí:** `backend/requirements.txt` (dòng 1–15), `backend/models/best.pt` (94.874.019 byte)
- **Hiện trạng:** Tất cả dependency Python dùng `>=` mở (không có `requirements.lock` / `uv.lock`). File `best.pt` nặng **94,87 MB** (sát trần cứng 100 MB của GitHub!) được commit thẳng vào Git.
- **Rủi ro / Nguy hại:** Dễ gãy build khi thư viện lớn (`fastapi`, `ultralytics`, `firebase-admin`, `pydantic`) ra bản phá tương thích; clone repo rất nặng và có nguy cơ bị GitHub chặn push nếu model tăng thêm >5 MB.
- **Phương án khắc phục:** Ghim phiên bản chính xác hoặc tạo lockfile; chuyển `best.pt` sang **Git LFS**, GitHub Releases, hoặc Hugging Face Hub / S3 tải về lúc build/deploy.

### `TECH-07` · MEDIUM · `community.js` gọi lại `initDataListener()` (tải 100 doc) sau mỗi lượt like & gọi trùng `loadProfile()`
- **Vị trí:** `frontend/assets/js/pages/community.js` (dòng 138, 892, 1001, 1005), `frontend/assets/js/pages/profile.js` (dòng 48, 55)
- **Hiện trạng:** Bấm thích 1 bài viết → tải lại 50 posts + 50 projects từ Firestore! Lúc đăng nhập `community.js` gọi `loadProfile()` hai lần liên tiếp. `profile.js` gọi cả `loadMe()` (`/api/me`) lẫn `dailyLogin()` (vốn đã trả `state`).
- **Rủi ro / Nguy hại:** Lãng phí Firestore reads, làm giật cuộn trang và giảm phản hồi UI khi bấm Like.
- **Phương án khắc phục:** Cập nhật lạc quan (optimistic UI) số tim trực tiếp trên card hiện tại thay vì reload 100 bài; bỏ các lời gọi API/Firestore trùng lặp.

### `TECH-08` · MEDIUM · Đóng băng phiên bản Firebase SDK lệch nhau (v9.6.1 compat vs v10.7.1 modular)
- **Vị trí:** `frontend/lesson/index.html` (dòng 28–30) ↔ các trang còn lại (`10.7.1`)
- **Hiện trạng:** Trang Giáo án dùng **Firebase v9.6.1 compat (2021)**, toàn bộ trang khác dùng **v10.7.1 modular**.
- **Rủi ro / Nguy hại:** Trùng lặp cache SDK, khó bảo trì, bỏ lỡ các bản vá bảo mật và tối ưu hiệu năng giữa 2 đời SDK.
- **Phương án khắc phục:** Nâng cấp `lesson.js` / `lesson-projects.js` / `lesson-auth-guard.js` sang Firebase v10 modular đồng bộ toàn dự án.

### `TECH-09` · MEDIUM · `recommend.js` có thể sinh `NaN` nếu gọi `gamma(k)` trực tiếp với `k < 1/3`
- **Vị trí:** `frontend/assets/js/core/recommend.js` (dòng 33–43)
- **Hiện trạng:** Thuật toán Marsaglia–Tsang chỉ hợp lệ với `k >= 1` (hiện `makeTaste` có `Math.max(1, ...)`, nên an toàn trong luồng chính, nhưng hàm `beta` được export công khai).
- **Phương án khắc phục:** Thêm nhánh chuẩn `if (k < 1) return gamma(k + 1, rand) * Math.pow(rand(), 1 / k);` hoặc kiểm tra tham số đầu vào.

### `TECH-10` · LOW · `backend/config.py` patch toàn cục `urllib3.util.connection.HAS_IPV6 = False`
- **Vị trí:** `backend/config.py` (dòng 12)
- **Hiện trạng:** Tắt IPv6 toàn tiến trình Python ở import time.
- **Rủi ro / Nguy hại:** Có thể làm lỗi kết nối trên một số hạ tầng cloud chỉ có IPv6 hoặc ảnh hưởng ngoài ý muốn tới SDK khác.
- **Phương án khắc phục:** Chỉ áp dụng tùy chọn qua biến môi trường (vd `DISABLE_IPV6=1`) trên mạng cục bộ gặp lỗi IPv6.

### `TECH-11` · LOW · Thiếu chuẩn logging, `/health` endpoint & test tự động CI/CD
- **Vị trí:** Toàn bộ `backend/` (dùng `print()`), `.github/` (không tồn tại)
- **Hiện trạng:** Chưa có GitHub Actions CI chạy `test_security.py`, `test_flows.py`, `recommend.test.js`; chưa có `/health` / `/ready` endpoint để orchestrator theo dõi (endpoint `/` trả cả thông tin model đang chạy); dùng `print()` thay vì module `logging`.
- **Rủi ro / Nguy hại:** Khó phát hiện lỗi hồi quy và khó vận hành/debug trên production.
- **Phương án khắc phục:** Thêm `logging`, `/health`, ẩn tên model nội bộ khỏi `/` nếu không cần, và thiết lập GitHub Actions CI.

### `TECH-12` · LOW · CSS lạm dụng `!important` (138 lần) & chưa có `prefers-color-scheme`
- **Vị trí:** `frontend/assets/css/**/*.css`
- **Hiện trạng:** Quét toàn bộ CSS phát hiện **138 lần `!important`**, tiềm ẩn xung đột specificity khi mở rộng giao diện. Điểm cộng: đã có 9 rule `prefers-reduced-motion` và 25 rule `focus-visible`.
- **Phương án khắc phục:** Rà soát gỡ dần `!important` khi chuẩn hóa design system (`tokens.css` → `theme.css`).

### `TECH-13` · LOW · Chưa có cơ chế version/asset hash cho CSS/JS & cấu trúc `backend/` không còn khớp comment cũ
- **Vị trí:** `frontend/_headers`, `frontend/assets/js/pages/profile.js` (dòng 5), `frontend/assets/js/core/mascot.js` (dòng 10), `backend/lesson_plan.py` (dòng 215), `backend/detect.py` (dòng 23)
- **Hiện trạng:** Một số comment bị lỗi thời:
  - Tham chiếu đường dẫn cũ `backend/ai4green/domain/economy.py` (file thật là `backend/economy.py`).
  - `detect.py` ghi `ảnh > 60 MP` nhưng code đặt `30_000_000` (30 MP).
  - `lesson_plan.py` ghi *"Hạn mức tháng"* dù đã bỏ hạn mức.
  - `frontend/_headers` đặt `max-age=0, must-revalidate` giúp không kẹt cache nhưng tăng số request 304 mỗi lần chuyển trang.
- **Phương án khắc phục:** Dọn comment sai lệch để tránh gây hiểu nhầm cho thành viên mới; cân nhắc build step nhẹ để hash asset khi phát triển lớn.

---

## 6. PHẦN D — TRẢI NGHIỆM NGƯỜI DÙNG, GIAO DIỆN & KHẢ NĂNG TIẾP CẬN (`UX-*`)

### `UX-01` · HIGH · Hai trang "Cài đặt" tách biệt & 3 nút công tắc (Toggle) GIẢ hoàn toàn
- **Vị trí:** `frontend/community/index.html` (dòng 464–549) ↔ `frontend/cai-dat/index.html`
- **Hiện trạng:**
  - Trong `community/`:
    - Tab **Thông báo** (`notificationsView`) chỉ hiển thị **1 thông báo tĩnh hardcoded** (*"Chào mừng đến với AI4Green! ... Vừa xong"*).
    - Tab **Cài đặt** (`settingsView`) có 3 công tắc **không có `id`, không có event listener, không lưu dữ liệu**: *"Thông báo email"*, *"Thông báo đẩy"*, và đặc biệt **"Hồ sơ công khai"**.
  - Lưu hồ sơ trong `community.js` (`saveProfile`) ghi thẳng Firestore (không có giới hạn ký tự), khác hẳn `/cai-dat/` gọi `POST /api/me/profile` (giới hạn 40/80 ký tự và có avatar MBTI).
- **Rủi ro / Nguy hại:** **Phá hủy niềm tin người dùng** — học sinh/phụ huynh tắt công tắc *"Hồ sơ công khai"* tưởng hồ sơ đã riêng tư, nhưng thực tế chẳng có gì thay đổi!
- **Phương án khắc phục:** Hợp nhất 1 trang Cài đặt duy nhất (redirect tab Cài đặt trong Cộng đồng sang `/cai-dat/`); ẩn hoặc gắn nhãn "Sắp ra mắt" cho các tính năng chưa có backend (Thông báo, Push, Email notification).

### `UX-02` · HIGH · Màn hình Giáo án báo cứng "AI (VAI – Viettel)" dù thực tế có thể đang chạy Gemini
- **Vị trí:** `frontend/assets/js/pages/lesson.js` (dòng 491), `frontend/detect/index.html` (dòng 139)
- **Hiện trạng:**
  - Trang Giáo án hiện *"AI (VAI – Viettel) đang soạn bài, khoảng 10–30 giây..."* bất kể backend có cấu hình `VAI_API_KEY` hay đang chạy Gemini.
  - Trang Quét rác trộn tiếng Anh khó hiểu cho trẻ 6–15 tuổi: *"Làm đúng để kết quả Detect chính xác hơn"*, *"Server AI"*.
- **Rủi ro / Nguy hại:** Thông tin sai lệch khi backend dùng Gemini (và không tận dụng được giá trị phản hồi `engine` từ server); giảm sự thân thiện cho học sinh tiểu học/THCS.
- **Phương án khắc phục:** Đổi sang thông báo trung lập (*"AI đang soạn bài..."*) và hiển thị tên engine thực tế sau khi nhận response (`data.engine`). Việt hóa toàn bộ từ *"Detect"*, *"Server AI"*.

### `UX-03` · MEDIUM · Không có link "Lớp học" trên thanh điều hướng chính
- **Vị trí:** `frontend/cai-dat/index.html` (dòng 28–35, 71), `frontend/lop-hoc/index.html` (dòng 2, 28–35)
- **Hiện trạng:** Tính năng Lớp học bị chôn sâu 3 bước: *Hồ sơ → cuộn xuống → Tạo & quản lý lớp của tôi*. Ngoài ra khi vào `/lop-hoc/`, `data-page="classes"` không khớp mục nào trên navbar nên không tô sáng trang đang mở.
- **Rủi ro / Nguy hại:** Giáo viên và học sinh khó tìm thấy tính năng quản lý lớp học.
- **Phương án khắc phục:** Bổ sung liên kết rõ ràng từ trang Giáo án / Profile / dropdown Hồ sơ (hoặc trên navbar nếu còn chỗ) và xử lý highlight active nav state cho `classes`.

### `UX-04` · MEDIUM · `detect/index.html` thiếu `capture="environment"` và thông báo hữu ích khi không phát hiện vật thể
- **Vị trí:** `frontend/detect/index.html` (dòng 121), `frontend/assets/js/pages/detect.js` (dòng 183–184, 236–238, 605)
- **Hiện trạng:** Khi AI không nhận diện được vật thể nào (`items: []`), hệ thống vẫn báo xanh *"Nhận diện hoàn tất!"* rồi chuyển sang bảng trống không có hướng dẫn chụp lại hay nút mở nhanh mục thêm thủ công. Trên điện thoại, input ảnh chưa gợi ý mở camera sau (hoặc nút "Chụp ảnh" riêng).
- **Rủi ro / Nguy hại:** Học sinh tiểu học bối rối tưởng ứng dụng hỏng hoặc bấm nhầm.
- **Phương án khắc phục:** Khi `items.length === 0`, giữ ở màn hình chụp hoặc hiện banner gợi ý thân thiện (kèm ảnh mẫu tốt/xấu và nút mở nhanh "Thêm vật liệu thủ công"). Giới hạn `accept="image/jpeg,image/png,image/webp"` khớp backend.

### `UX-05` · MEDIUM · Khả năng tiếp cận (Accessibility) chưa đầy đủ ở các Modal, ảnh và nút
- **Vị trí:** `frontend/admin/index.html` (1 ảnh thiếu `alt`), `frontend/community/index.html` (2 ảnh thiếu `alt`), `frontend/lesson/index.html` (1 ảnh thiếu `alt`), `frontend/assets/js/pages/detect.js` (dòng 467), `frontend/assets/js/pages/profile.js` (dòng 378), `frontend/assets/js/core/ui.js` (dòng 158)
- **Hiện trạng:**
  - Một số thẻ `<img>` (bao gồm ảnh từng bước trong `detect.js` và `community.js`) thiếu thuộc tính `alt` và fallback `onerror`.
  - Modal trắc nghiệm `quizModal` và `buyModal` trong `profile.js` thiếu `focus trap` (nhấn Tab sẽ nhảy ra nền sau modal).
  - `AI4G.confirm` dùng `id="ai4gDlgTitle"` cố định — trùng ID nếu có 2 dialog mở đồng thời.
  - `detect.js` dùng `class="... focus:ring-0"` và `11` chỗ `outline: none` trong CSS có thể làm mất dấu focus với người dùng bàn phím.
  - Nút mắt xem mật khẩu (`eyeBtn` ở `login.js`) thiếu cập nhật `aria-label` / `aria-pressed`.
- **Rủi ro / Nguy hại:** Giảm khả năng sử dụng cho người dùng bàn phím/screen reader và chưa đạt chuẩn WCAG 2.1 AA cho sản phẩm giáo dục.
- **Phương án khắc phục:** Bổ sung `alt` mô tả/rỗng có chủ đích, thêm `focus trap` cho modal, tạo ID động cho dialog, bổ sung `onerror` cho ảnh ngoài.

### `UX-06` · MEDIUM · `community.js` — `viewProject` ở Admin thiếu ảnh các bước khi duyệt bài
- **Vị trí:** `frontend/assets/js/pages/admin.js` (dòng 524–526)
- **Hiện trạng:** Modal xem chi tiết dự án trong trang Admin chỉ hiển thị `s.text`, **không hiển thị `s.image` (ảnh từng bước)** lẫn `content_html`.
- **Rủi ro / Nguy hại:** Admin có thể **vô tình duyệt nhầm** dự án có chứa ảnh độc hại/không phù hợp nằm trong các bước hướng dẫn!
- **Phương án khắc phục:** Hiển thị đầy đủ ảnh các bước (qua `safeUrl`) và xem trước video an toàn (qua `safeEmbed`) trong modal kiểm duyệt của Admin.

### `UX-07` · MEDIUM · Thiếu phản hồi lỗi mạng / trạng thái loading ở một số luồng
- **Vị trí:** `frontend/assets/js/pages/classes.js` (dòng 32–37), `frontend/assets/js/core/api.js` (dòng 293–297), `frontend/assets/js/pages/community.js` (dòng 1452)
- **Hiện trạng:**
  - Trang `/lop-hoc/` không hiển thị skeleton/spinner khi đang tải danh sách lớp.
  - `AI4G.loadMe` nuốt mọi lỗi trả về `null` (khó phân biệt chưa đăng nhập hay server die).
  - `community.js` gọi `viewGuideDetails(sharedProjectId)` không có `.catch()`.
- **Rủi ro / Nguy hại:** Người dùng thấy màn hình trắng khi mạng chậm hoặc lỗi im lặng (silent failure).
- **Phương án khắc phục:** Thêm skeleton/loading state cho Lớp học, phân biệt trạng thái lỗi mạng vs chưa đăng nhập, và thêm `.catch()` hiển thị toast rõ ràng khi link chia sẻ không tồn tại.

### `UX-08` · LOW · Thiếu kiểm tra chéo `grade` và `classNo` ở trang Giáo án
- **Vị trí:** `frontend/lesson/index.html` (dòng 165–178)
- **Hiện trạng:** Có thể chọn *"Tiểu học (CV 2345)"* nhưng nhập *"Lớp 12"*, hoặc chọn *"THPT (CV 5512)"* nhưng nhập *"Lớp 1"*.
- **Phương án khắc phục:** Tự động giới hạn `min/max` của `classNo` theo `grade` (Tiểu học: 1–5, THCS: 6–9, THPT: 10–12).

### `UX-09` · LOW · Thiếu hỗ trợ WebGL fallback trong Hướng dẫn 3D (`kit3d.js`)
- **Vị trí:** `frontend/assets/js/pages/kit3d.js` (dòng 28–37)
- **Hiện trạng:** Không bắt lỗi khởi tạo `THREE.WebGLRenderer` hay sự kiện `webglcontextlost`; không `.dispose()` `PMREMGenerator`/`RoomEnvironment`.
- **Rủi ro / Nguy hại:** Trên máy tính phòng tin học cũ ở trường (driver yếu/tắt WebGL), màn hình 3D trắng xóa hoặc crash.
- **Phương án khắc phục:** Bọc khởi tạo WebGL trong `try/catch` và fallback sang hiển thị hướng dẫn 2D/văn bản từng bước + ảnh bìa.

### `UX-10` · LOW · Thiếu nút "Quay lại / Chỉnh sửa" khi xem dự án cộng đồng & deep-link ở trang Detect
- **Vị trí:** `frontend/assets/js/pages/detect.js` (dòng 698), `frontend/assets/js/pages/community.js` (dòng 1234–1269)
- **Hiện trạng:** Trang `detect/` không hỗ trợ mở thẳng 1 dự án bằng URL (`?id=...`). Trong trang hồ sơ Cộng đồng, tác giả không thể tự sửa hoặc xóa dự án/bài viết đã đăng của chính mình (dù `firestore.rules` đã cho phép!).
- **Phương án khắc phục:** Thêm hỗ trợ URL `?id=...` ở `detect.js` và thêm nút Sửa / Xóa cho bài của chính tác giả trong `community.js`.

### `UX-11` · LOW · `detect.js` thiên lệch thuật toán sở thích khi học sinh chỉ "xem thử" thẻ xếp dưới
- **Vị trí:** `frontend/assets/js/pages/detect.js` (dòng 416–422)
- **Hiện trạng:** Khi mở dự án thứ 5 để xem thử, hàm `taste.open(p, state.ranked.slice(0, i))` cộng điểm phạt (`b += 0.5`) cho tất cả 4 dự án xếp trên dù người dùng chưa hề bác bỏ chúng.
- **Phương án khắc phục:** Chỉ phạt nhẹ hơn (`b += 0.1`–`0.2`) hoặc dựa trên tín hiệu bỏ qua rõ ràng (vd cuộn qua không mở, hoặc nút "Không thích").

### `UX-12` · LOW · Dư thẻ HTML `<p></p>` rỗng & `community.js` thiếu `rel="noopener noreferrer"`/fallback đồng bộ
- **Vị trí:** `frontend/cai-dat/index.html` (dòng 77), `frontend/index.html` (dòng 551), `frontend/assets/js/core/ui.js` (dòng 121–129, 190)
- **Chi tiết:** Thẻ `<p></p>` rỗng vô nghĩa; link GitHub ở footer thiếu `target="_blank" rel="noopener noreferrer"` (không bắt buộc nhưng nên nhất quán); `ui.js` `toast().update()` tái sử dụng `_remain` cũ nếu chuyển loại toast; `setTimeout` focus dialog sau 30ms có thể chạy khi dialog đã bị đóng nhanh.

---

## 7. PHẦN E — KHẢ NĂNG ỨNG DỤNG THỰC TẾ, PHÁP LÝ & LOGIC SẢN PHẨM (`PROD-*`)

### `PROD-01` · CRITICAL · Thiếu hoàn toàn Chính sách bảo mật, Điều khoản sử dụng & Cơ chế đồng ý cho trẻ em
- **Vị trí:** Toàn bộ website (footer `frontend/index.html`, `frontend/login.html`)
- **Hiện trạng:** Ứng dụng hướng đến **học sinh 6–15 tuổi tại Việt Nam**, thu thập email, tên, ảnh đại diện, bài làm học sinh và kết quả trắc nghiệm tính cách MBTI, đồng thời gửi dữ liệu sang bên thứ ba (Firebase, Gemini, Viettel AI, ImgBB, Cloudflare Analytics) — **nhưng KHÔNG hề có trang Chính sách bảo mật (Privacy Policy), Điều khoản sử dụng (ToS), hay quy trình xin phép phụ huynh/nhà trường**. Trong khi đó trang chủ lại khẳng định *"Bảo mật — Thông tin được bảo vệ"*!
- **Rủi ro / Nguy hại:** Không đủ điều kiện pháp lý triển khai vào trường học tại Việt Nam (Nghị định 13/2023/NĐ-CP yêu cầu sự đồng ý của phụ huynh/người giám hộ cho trẻ em); dễ bị từ chối khi dự thi/gọi vốn/hợp tác sở GD&ĐT.
- **Phương án khắc phục:** Soạn và liên kết công khai trang Chính sách bảo mật, Điều khoản sử dụng, quy tắc cộng đồng an toàn cho trẻ em và cơ chế yêu cầu xóa dữ liệu cá nhân.

### `PROD-02` · CRITICAL · Thiếu cảnh báo an toàn "Cần người lớn" ở trang Cộng đồng & bỏ sót rác nguy hại (pin, bóng đèn, thủy tinh)
- **Vị trí:** `frontend/assets/js/pages/community.js` (dòng 797–839), `backend/detect.py` (dòng 61–62), `frontend/assets/js/core/catalog.js`
- **Hiện trạng:**
  - `detect.js` có thẻ **"Bước 0 · Làm sạch"** và **"Cần người lớn"** (dao rọc giấy, súng keo nóng, mép lon sắc...), nhưng khi học sinh mở **cùng dự án đó ở trang Cộng đồng (`viewGuideDetails`)**, **toàn bộ cảnh báo an toàn & bước làm sạch biến mất hoàn toàn!**
  - Trong `backend/detect.py`, `battery` (pin) và `light_bulb` (bóng đèn) được xếp chung nhóm rác tái chế `EXTENDED_LABELS_VI` mà không có phân loại rác thải nguy hại.
- **Rủi ro / Nguy hại:** **Nguy cơ mất an toàn thể chất cho trẻ em** (bỏng súng keo nóng, đứt tay bởi lon nhôm/dao rọc giấy, ngộ độc/cháy nổ nếu trẻ nghịch pin/bóng đèn vỡ).
- **Phương án khắc phục:** Tái sử dụng component `cleanCard` + `guideSafety` cho mọi nơi hiển thị hướng dẫn dự án (`community.js`, `detect.js`, `kit3d.js`). Tách nhóm **Rác nguy hại** (`battery`, `light_bulb`) ở backend/frontend với hướng dẫn thu gom đúng nơi quy định, cấm đưa vào gợi ý làm đồ thủ công.

### `PROD-03` · HIGH · Sai thuật ngữ pháp lý giáo dục Việt Nam trên trang chủ ("Thông tư 5512, 2345")
- **Vị trí:** `frontend/index.html` (dòng 339)
- **Hiện trạng:** Trang chủ viết *"Tự động áp dụng chuẩn GDPT 2018 và **Thông tư 5512, 2345**"*. Trên thực tế đó là **Công văn 5512/BGDĐT-GDTrH** (18/12/2020) và **Công văn 2345/BGDĐT-GDTH** (07/06/2021) — ngay trong `backend/lesson_plan.py` (dòng 5, 8) cũng đã viết đúng là "Công văn".
- **Rủi ro / Nguy hại:** Lỗi kiến thức chuyên môn cơ bản khiến giáo viên và hội đồng chuyên môn ngành giáo dục mất thiện cảm/đánh giá thấp độ tin cậy của sản phẩm ngay từ trang chủ.
- **Phương án khắc phục:** Sửa thành *"Công văn 5512/BGDĐT-GDTrH và Công văn 2345/BGDĐT-GDTH"*.

### `PROD-04` · HIGH · Số liệu quảng bá & logo đối tác trên trang chủ thiếu nhất quán / dễ gây nghi vấn trung thực
- **Vị trí:** `frontend/index.html` (dòng 382–422)
- **Hiện trạng:**
  - Hiển thị số liệu **"50+ Trường học đối tác"**, **"10,000+ Học sinh tham gia"**, **"500+ Giáo viên sử dụng"**, **"95% Đánh giá tích cực"** — trong khi hạ tầng kỹ thuật hiện chạy qua ngrok máy cá nhân với giới hạn RAM *"đủ cho bản demo"*.
  - Nhiều tên file ảnh đối tác **lệch hoàn toàn** so với thẻ `alt`:
    - `moet.webp` → `alt="FPT"`
    - `stem-vietnam.webp` → `alt="Trường Đại học Sư phạm Hà Nội"`
    - `secondary-school.webp` → `alt="miai.vn"`
    - `high-school.webp` → `alt="Learn To Leap"`
- **Rủi ro / Nguy hại:** Nếu được trình bày trước ban giám khảo khoa học kỹ thuật, nhà đầu tư hoặc trường học, việc hiển thị logo Bộ GD&ĐT / trường ĐH / số liệu chưa kiểm chứng có thể dẫn đến **rủi ro uy tín hoặc vấn đề pháp lý về sử dụng nhãn hiệu**.
- **Phương án khắc phục:** Chỉ hiển thị logo và số liệu **có thật, đã được phép sử dụng bằng văn bản** (nếu đang thử nghiệm thì ghi rõ số liệu pilot); đổi tên file ảnh khớp đúng `alt` để không gây hiểu lầm.

### `PROD-05` · HIGH · Dễ gian lận hệ thống XP / Green Coin & phá hỏng Bảng xếp hạng
- **Vị trí:** `backend/economy.py` (dòng 28–35, 382–415), `frontend/assets/js/pages/community.js` (dòng 125, 770)
- **Hiện trạng:**
  - Mọi tài khoản đều có thể tự bấm *"Hoàn thành dự án"* mà không cần ảnh minh chứng hay xác nhận giáo viên → dễ farm **100 coin + 30 XP/ngày**.
  - Cộng thưởng đăng bài (`quick_post`, `project_post`) ngay lúc bấm đăng (chưa cần duyệt).
  - Lưu 5 giáo án rỗng liên tiếp → nhận **25 coin + 25 XP/ngày**.
  - Tổng cộng 1 script đơn giản có thể kiếm **~166 coin + 96 XP/ngày** mà không tái chế 1 món đồ nào!
  - Mất cân bằng game logic: đăng 1 bài chia sẻ ngắn được **5 XP**, trong khi **thực sự hoàn thành 1 dự án tái chế** chỉ được **3 XP**!
- **Rủi ro / Nguy hại:** Mất ý nghĩa giáo dục và động lực thi đua lành mạnh trên bảng xếp hạng và trong lớp học.
- **Phương án khắc phục:** Chỉ thưởng `quick_post`/`project_post` sau khi bài được duyệt (hoặc tách thưởng nhỏ khi đăng, lớn khi được duyệt); yêu cầu ảnh thành phẩm hoặc thời gian tối thiểu/xác nhận GV cho `project_completed` (và chỉ tính cho dự án `approved`); tăng XP cho `project_completed` cao hơn `quick_post` (vd: 15–20 XP).

### `PROD-06` · HIGH · Không phân biệt vai trò Giáo viên / Học sinh ở tính năng Lớp học & Giáo án
- **Vị trí:** `README.md` (dòng 38), `backend/classes.py`, `backend/lesson_plan.py`
- **Hiện trạng:** Hệ thống chủ đích bỏ chia vai (*"ai đăng nhập cũng dùng được hết"*). Tuy nhiên hệ quả thực tế là:
  - Bất kỳ học sinh nào cũng có thể tạo "lớp học", gửi mã lừa bạn vào để xem XP/số dự án và kích bạn ra khỏi lớp.
  - Bất kỳ học sinh nào cũng có thể dùng chức năng **chấm điểm bài tập / tạo giáo án** (tốn quota AI nặng nhất).
- **Rủi ro / Nguy hại:** Dễ phát sinh bắt nạt/trêu chọc học đường (tạo lớp giả, xem trộm tiến độ bạn) và làm cạn quota AI dành cho giáo viên thật.
- **Phương án khắc phục:** Cân nhắc bật xác minh nhẹ cho tính năng Giáo viên/Quản lý lớp (vd: email `.edu.vn` / yêu cầu duyệt / mã kích hoạt từ trường) hoặc tách rõ chế độ Học sinh vs Giáo viên (có thể chuyển đổi có kiểm soát).

### `PROD-07` · MEDIUM · Thư viện dự án `catalog.js` & Hướng dẫn 3D gắn cứng vào 26 ID Firestore
- **Vị trí:** `frontend/assets/js/core/catalog.js` (dòng 49–76), `frontend/assets/js/pages/detect.js` (dòng 308, 320, 437), `frontend/assets/js/pages/profile.js` (dòng 108)
- **Hiện trạng:** Metadata STEAM, độ tuổi, dụng cụ, cảnh báo nguy hiểm và hướng dẫn 3D đều map cứng theo **26 Firestore Document ID**. Đặc biệt, trang Thư viện cá nhân trong `profile.js` dòng 108 **lọc `.filter((id) => AI4G.guides3d && AI4G.guides3d[id])`**, tức là **bất kỳ dự án mới nào** (từ cộng đồng hoặc admin tạo thêm) dù học sinh đã bấm ♥ Lưu **cũng sẽ KHÔNG hiện ra trong Thư viện cá nhân!**
- **Rủi ro / Nguy hại:** Hệ thống không thể mở rộng (scale) sang 50–100+ dự án hoặc tự triển khai trên project Firebase mới mà không sửa code thủ công.
- **Phương án khắc phục:** Lưu các trường `steam`, `goal`, `age`, `tools`, `risk`, `science_idea` trực tiếp vào document `projects` trên Firestore (có form nhập trên Admin). Trong `profile.js`, hiển thị **mọi dự án đã lưu** (dự án có 3D thì kèm nút 3D, chưa có thì mở trang hướng dẫn thường).

### `PROD-08` · MEDIUM · Thiếu công cụ thực tế cho giáo viên quản lý lớp học
- **Vị trí:** `backend/classes.py`, `frontend/assets/js/pages/classes.js`
- **Hiện trạng:** Giáo viên chỉ xem được tổng XP và tổng số dự án — **không xem được học sinh đã làm những dự án cụ thể nào, ngày nào**, không có bài tập/giao nhiệm vụ theo lớp, không đổi được tên lớp, không làm mới được mã lớp nếu bị lộ, không xuất được bảng điểm CSV/Excel để nộp báo cáo.
- **Rủi ro / Nguy hại:** Giá trị ứng dụng thực tế tại trường học còn mỏng; giáo viên khó đưa vào tiết học chính khóa/hoạt động trải nghiệm thực tế.
- **Phương án khắc phục:** Bổ sung tối thiểu: xem chi tiết danh sách dự án học sinh đã hoàn thành, đổi tên lớp, xoay vòng mã lớp (regenerate code) và nút xuất CSV.

### `PROD-09` · MEDIUM · Quy trình AI không kiểm chứng được tính chính xác & độ an toàn sư phạm
- **Vị trí:** `backend/lesson_plan.py`, `backend/idea_studio.py`, `frontend/assets/js/pages/lesson.js`
- **Hiện trạng:** AI soạn giáo án, tạo phiếu bài tập và chấm bài học sinh không có disclaimer *"Nội dung do AI gợi ý, thầy cô cần kiểm tra lại trước khi sử dụng"*, không gắn nguồn/chuẩn SGK (Kết nối tri thức / Chân trời sáng tạo / Cánh diều). Đáng chú ý, ở Việt Nam cả 3 bộ SGK có thứ tự bài dạy và yêu cầu cần đạt khác nhau!
- **Rủi ro / Nguy hại:** Giáo án có thể sai kiến thức khoa học/lệch bài học của bộ SGK trường đang dùng; giáo viên phụ thuộc mù quáng vào nhận xét AI khi đánh giá học sinh.
- **Phương án khắc phục:** Thêm lựa chọn **Bộ SGK** ở Bước 1, thêm disclaimer rõ ràng trên giáo án/phiếu/nhận xét AI, và thêm nút báo lỗi nội dung AI để nhóm cải thiện prompt.

### `PROD-10` · MEDIUM · Quy trình quét rác chưa xử lý bối cảnh thực tế lớp học & trường học (offline/mạng yếu/thiếu đồ)
- **Vị trí:** `frontend/detect/index.html`, `frontend/assets/js/pages/detect.js`
- **Hiện trạng:** Nhiều lớp học ở Việt Nam có mạng chập chờn hoặc chặn CDN/ngrok. Khi backend mất kết nối, Bước 2 vẫn hiển thị được danh sách dự án nếu đã tải Firestore nhưng không cho học sinh bắt đầu thẳng từ nút *"Tự chọn vật liệu đang có"* ở ngay màn hình 1 mà không phải tải ảnh giả!
- **Rủi ro / Nguy hại:** Nếu học sinh không có điện thoại chụp hoặc AI backend sập, các em **bị kẹt ở Bước 1**, không dùng được tính năng chọn vật liệu thủ công để xem gợi ý!
- **Phương án khắc phục:** Thêm nút nổi bật **"Không có ảnh? Chọn vật liệu thủ công"** ngay ở Bước 1 để vào thẳng Bước 2 kể cả khi API `/predict` ngoại tuyến.

### `PROD-11` · LOW · Thiết kế Xưởng ý tưởng & Flashcard chưa có khả năng lưu nháp / chia sẻ thuận tiện
- **Vị trí:** `frontend/assets/js/pages/community-idea.js`, `frontend/assets/js/pages/flashcards.js`
- **Hiện trạng:** Trong Xưởng ý tưởng, nếu mạng lỗi hoặc lỡ đóng tab sau khi vẽ tay + AI tạo xong 6 bước, **mất hết bản nháp**. Ngoài ra ảnh bìa ghép đôi 50/50 cố định tỷ lệ `4:3` dễ cắt mất/để khoảng trắng lớn nếu vẽ canvas khác tỷ lệ.
- **Phương án khắc phục:** Lưu tạm bản nháp vào `localStorage`/`sessionStorage`; giữ nguyên aspect ratio thật của ảnh vẽ và SVG khi ghép lên canvas.

### `PROD-12` · LOW · Thiếu cơ chế báo cáo (Report) nội dung xấu / vi phạm cộng đồng
- **Vị trí:** `frontend/assets/js/pages/community.js`, `firebase/firestore.rules`
- **Hiện trạng:** Không có nút **"Báo cáo bài viết"** cho học sinh/giáo viên khi thấy bài spam, ảnh không phù hợp hoặc hướng dẫn mất an toàn trên bảng tin Cộng đồng.
- **Phương án khắc phục:** Thêm collection `reports` (chỉ tạo được, admin đọc/xử lý) và nút báo cáo gọn nhẹ trên mỗi bài viết/dự án.

### `PROD-13` · INFO · Chưa có đánh giá độ chính xác thực tế của model YOLO `best.pt` (Confusion matrix / OOD / ánh sáng yếu)
- **Vị trí:** `backend/models/best.pt`, `backend/detect.py`
- **Hiện trạng:** Không có tài liệu/báo cáo benchmark (mAP50, mAP50-95, precision/recall theo từng lớp trong 31 nhãn, tỷ lệ false positive khi chụp vật lạ ngoài đời như tay người/bàn ghế). Đáng chú ý, model được train theo `scripts/train-yolo-colab.ipynb` với các lớp cốt lõi nhưng backend mở rộng 31 nhãn phụ thuộc vào Gemini verify (chỉ chạy khi `yolo_conf < 0.60` — **nếu YOLO đoán sai nhưng tự tin 0.70 thì Gemini sẽ KHÔNG bao giờ kiểm tra lại!**).
- **Phương án khắc phục:** Công bố bộ đánh giá model (validation metrics), kiểm tra xem tất cả nhãn trong `best.pt` có nằm trong `CORE_LABELS_VI`/`EXTENDED_LABELS_VI` không, và thêm nút *"AI nhận sai? Gửi phản hồi"* để cải thiện dataset.

---

## 8. Điểm sáng đáng ghi nhận (Strengths)

Để đánh giá công bằng và khách quan, dự án đã làm tốt nhiều điểm nền tảng so với các dự án giáo dục tương đương:
- Đã **tách API key bí mật (`GEMINI_API_KEY`, `VAI_API_KEY`, `serviceAccount.json`) về backend**, không đẩy `.env` hay `serviceAccount.json` lên Git.
- Logic **XP / Green Coin / Cửa hàng Mascot / MBTI** được bảo vệ tốt bằng **Firestore Transactions** ở backend; client không tự cộng coin/xp được.
- Có sẵn **nhật ký nhận thưởng idempotent (`reward_events`)** chống click đúp nhận thưởng 2 lần và giới hạn theo ngày (`daily_cap`).
- Thiết kế **sinh khung giáo án CV 5512 / CV 2345 bằng code** (AI chỉ điền JSON nội dung rồi `escape()`) giúp giảm hẳn rủi ro vỡ bố cục và XSS từ AI.
- Đã tích hợp **DOMPurify 3.1.6** trên trang `lesson/` và `community/`, cùng bộ lọc URL `safeUrl`, `sameOriginPath` và whitelist iframe video `EMBED_HOSTS`.
- Có ý thức bảo mật sớm với bộ test `test_security.py`, `test_flows.py` (kể cả test decompression bomb 81 MP!) và `recommend.test.js`.
- Hệ thống tài nguyên (`catalog.js`, `guides3d.js`, `mascot.js`, `economy.py`, `personality.py`, 16 avatar SVG) **khớp nhau 100%** khi kiểm tra chéo tự động.
- CSS hỗ trợ tốt `prefers-reduced-motion` và `focus-visible`; không có link nội bộ bị hỏng.

---

## 9. Lộ trình khắc phục đề xuất (Pre-Launch Checklist)

### Giai đoạn P0 — Bắt buộc xử lý ngay trước khi demo công khai / pilot
- [ ] **`SEC-01`**: Khóa quyền đọc collection `users` trong `firestore.rules`, tách bảng xếp hạng công khai.
- [ ] **`SEC-02`**: Bắt buộc bài mới là `status: "pending"`, chặn đọc bài chưa duyệt, lọc `status == "approved"` trên toàn bộ frontend.
- [ ] **`BUG-01`**: Chuyển upload ảnh sang Firebase Storage hoặc backend (sửa lỗi `imgbbApiKey: ""` chặn toàn bộ đăng bài).
- [ ] **`BUG-02`**: Deploy backend lên cloud ổn định thay thế ngrok máy cá nhân.
- [ ] **`SEC-03`**: Gỡ bỏ `/api/ai/generate` mở, thay bằng `/api/ai/worksheet` và `/api/ai/grade` có kiểm soát schema & budget.
- [ ] **`SEC-04`**: Sửa lỗ hổng giả mạo `X-Forwarded-For` và dọn dẹp `_guest_scans`.
- [ ] **`PROD-01`**: Bổ sung Chính sách bảo mật, Điều khoản sử dụng và cảnh báo đồng ý dữ liệu trẻ em (Nghị định 13/2023/NĐ-CP).
- [ ] **`PROD-02`**: Đưa cảnh báo an toàn & "Bước 0 làm sạch" lên Cộng đồng; cảnh báo nguy hại cho pin/bóng đèn.

### Giai đoạn P1 — Hoàn thiện để giáo viên & học sinh dùng thật trong lớp học
- [ ] **`BUG-03`**: Chuyển ảnh bài chấm khỏi document Firestore sang Storage/subcollection (tránh nổ trần 1 MB).
- [ ] **`BUG-04`**: Đồng bộ 12 nhãn vật liệu thiếu giữa `detect.py` và `config.js`.
- [ ] **`BUG-05`**: Thêm `ImageOps.exif_transpose`, sửa `compressImage`, hiển thị `data.image` có bounding box.
- [ ] **`BUG-06`, `BUG-07`, `BUG-08`**: Sửa auto-save khi edit giáo án/phiếu, bỏ ghi đè mock data khi YOLO lỗi, reset `currentBase64Img` trong `addAnotherStudent`.
- [ ] **`BUG-09`, `TECH-01`**: Chuẩn hóa `created_at` về `serverTimestamp()` và thêm `orderBy` + phân trang.
- [ ] **`SEC-05`, `SEC-06`, `SEC-07`, `SEC-08`**: Xác minh email, ẩn lỗi thô Gemini, thêm Security Headers vào `_headers`, thêm nhắc nhở che PII học sinh.
- [ ] **`UX-01`, `PROD-03`, `PROD-04`**: Hợp nhất trang Cài đặt & gỡ công tắc giả, sửa "Thông tư" → "Công văn", rà soát trung thực số liệu & logo đối tác.
- [ ] **`PROD-05`, `PROD-06`**: Cân bằng kinh tế XP/coin, chặn farm thưởng và bảo vệ tính năng GV/Lớp học khỏi lạm dụng.

### Giai đoạn P2 — Chất lượng, vận hành dài hạn & mở rộng
- [ ] **`BUG-10` → `BUG-16`**: Hợp nhất paste listener, sửa filter Admin, validation số âm/duration, nút Rời lớp, xuất DOCX chuẩn giữ dấu tiếng Việt, dọn bug nhỏ ở `profile.js`/`detect.js`/`login.js`/`kit3d.js`.
- [ ] **`TECH-02` → `TECH-13`**: Giảm timeout fallback, tối ưu N+1 reads/batch/transaction, sửa `vai_json`, ghim lockfile, chuyển `best.pt` sang Git LFS/Cloud, nâng cấp Firebase SDK đồng bộ v10, thêm CI/CD.
- [ ] **`UX-02` → `UX-12`, `PROD-07` → `PROD-13`**: Nút chọn vật liệu thủ công ngay Bước 1, đưa metadata dự án lên Firestore, cải thiện Lớp học (CSV/xoay mã lớp), chọn bộ SGK, nút báo cáo vi phạm, WebGL fallback, kiểm định A11y WCAG 2.1 AA, benchmark `best.pt`.
