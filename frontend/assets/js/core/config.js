/**
 * CẤU HÌNH CHUNG CHO TOÀN BỘ FRONTEND — chỉ cần sửa ở file này.
 *
 * Nạp file này TRƯỚC mọi script khác của trang:
 *   <script src="../assets/js/core/config.js"></script>
 *
 * Lưu ý: Firebase apiKey KHÔNG phải bí mật (Google thiết kế để công khai, được bảo vệ bởi
 * firestore.rules). Các key bí mật (Gemini...) chỉ nằm ở backend.
 */
(function (root) {
  "use strict";

  const config = {
    // Địa chỉ backend FastAPI (không có dấu "/" ở cuối).
    // Khi chạy local:   "http://localhost:8000"
    // Khi đã deploy:     ví dụ "https://ai4green-api.onrender.com"
    apiBaseUrl: "https://illusive-synopses-negotiate.ngrok-free.dev",

    firebase: {
      apiKey: "AIzaSyChybYZOq1UPBexD0JCCWLCqN6Gt2iOabQ",
      authDomain: "ai4green-final.firebaseapp.com",
      projectId: "ai4green-final",
      storageBucket: "ai4green-final.firebasestorage.app",
      messagingSenderId: "408859376522",
      appId: "1:408859376522:web:6c354652d0178cd99ae673",
      measurementId: "G-6YDH51335W",
    },

    // Email admin: chỉ dùng để HIỂN THỊ giao diện admin.
    // Quyền thật được kiểm tra trong firestore.rules (hàm isAdmin) — sửa cả 2 nơi khi đổi admin.
    adminEmails: ["doducquyetlop5a@gmail.com"],

  };

  // Web chạy trên máy (localhost:5500) thì gọi thẳng backend trên máy, không cần ngrok.
  if (/^(localhost|127\.0\.0\.1)$/.test((root.location && root.location.hostname) || "")) config.apiBaseUrl = "http://localhost:8000";

  // Danh mục vật liệu chuẩn cho các dự án tái chế STEM (tương thích cả dự án cũ trên Firestore và model YOLO mới)
  const MATERIALS = [
    { key: "plastic_bottle", label: "Chai nhựa" },
    { key: "aluminum_caps", label: "Nắp chai" },
    { key: "paper_cups", label: "Cốc giấy" },
    { key: "tongue_depressor", label: "Que đè lưỡi" },
    { key: "cardboard", label: "Bìa carton" },
    { key: "straw", label: "Ống hút" },
    { key: "aluminum_can", label: "Lon nhôm" },
    { key: "plastic_cup", label: "Cốc nhựa" },
    { key: "milk_bottle", label: "Hộp sữa/nước" },
    { key: "plastic_bag", label: "Túi nilon" },
    { key: "paper_bag", label: "Túi giấy" },
    { key: "combined_plastic", label: "Bao bì nhựa" },
    { key: "foil", label: "Giấy bạc" },
    { key: "foam_cup", label: "Cốc xốp" },
    { key: "zipper_bag", label: "Túi zipper" },
    { key: "cling_film", label: "Màng bọc thực phẩm" },
    { key: "paper_plate", label: "Đĩa giấy" },
    { key: "plastic_container_pp", label: "Hộp nhựa PP" },
    { key: "plastic_container_pet", label: "Hộp nhựa PET" },
    { key: "detergent_bottle", label: "Chai nước rửa chén" },
    { key: "shampoo_bottle", label: "Chai dầu gội" },
  ];

  // Ánh xạ các mã vật liệu từ model YOLO/Gemini và trang Admin sang mã chuẩn thống nhất trên Firestore
  const MATERIAL_ALIASES = {
    tetra_pak: "milk_bottle",
    paper_cup: "paper_cups",
    plastic_bottle_cap: "aluminum_caps",
    metal_bottle_cap: "aluminum_caps",
    noodle_wrapper: "combined_plastic",
    snack_wrapper: "combined_plastic",
    aluminum_foil: "foil",
    steel_can: "aluminum_can",
    plastic_straw: "straw",
    paper_straw: "straw",
    popsicle_stick: "tongue_depressor",
    stirring_stick_wood: "tongue_depressor",
    paper_box: "cardboard",
    paper: "cardboard",
    yogurt_cup: "plastic_cup",
  };

  const HAZARDOUS_MATERIALS = {
    battery: "Pin",
    light_bulb: "Bóng đèn",
    glass_bottle: "Chai thủy tinh",
    glass_jar: "Hũ thủy tinh",
  };
  const MATERIAL_MAP = {
    ...Object.fromEntries(MATERIALS.map((m) => [m.key, m.label])),
    ...HAZARDOUS_MATERIALS,
    other: "Vật liệu khác",
  };

  root.AI4G = root.AI4G || {};
  root.AI4G.config = config;
  root.AI4G.MATERIALS = MATERIALS;
  root.AI4G.MATERIAL_ALIASES = MATERIAL_ALIASES;
  root.AI4G.MATERIAL_MAP = MATERIAL_MAP;
  root.AI4G.HAZARDOUS_MATERIALS = HAZARDOUS_MATERIALS;

  // Mở file HTML bằng cách nháy đúp (file://) thì trình duyệt CHẶN các file JS dạng module
  // → nút bấm, chuyển tab... không chạy. Hiện cảnh báo để người dùng mở đúng cách.
  if (root.location && root.location.protocol === "file:") {
    const showWarning = () => {
      const bar = document.createElement("div");
      bar.setAttribute("role", "alert");
      bar.innerHTML =
        "<b><i class=\"ri-alert-line\" aria-hidden=\"true\"></i> Trang đang được mở trực tiếp từ file nên các nút và tab sẽ không hoạt động.</b> " +
        "Hãy chạy <code>python -m http.server 5500</code> trong thư mục frontend (hoặc dùng Live Server trong VS Code) " +
        "rồi mở <code>http://localhost:5500</code>.";
      Object.assign(bar.style, {
        position: "fixed", top: "0", left: "0", right: "0", zIndex: "100000",
        padding: "12px 16px", background: "#b91c1c", color: "#fff",
        font: "500 15px/1.4 system-ui, sans-serif", textAlign: "center",
      });
      document.body.prepend(bar);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showWarning);
    else showWarning();
  }
})(window);
