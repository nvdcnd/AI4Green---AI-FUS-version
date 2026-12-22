/**
 * Client gọi backend + vài tiện ích dùng chung (escape HTML, thông báo thưởng coin).
 *
 * Nạp sau config.js:
 *   <script src="../assets/js/core/config.js"></script>
 *   <script src="../assets/js/core/api.js"></script>
 *
 * Mọi hàm cần đăng nhập nhận `user` là đối tượng Firebase User (cả SDK v9 modular lẫn compat
 * đều có user.getIdToken()). Backend dùng token này để biết chắc ai đang gọi.
 */
(function (root) {
  "use strict";

  const AI4G = (root.AI4G = root.AI4G || {});

  function baseUrl() {
    return (AI4G.config && AI4G.config.apiBaseUrl) || "";
  }

  async function request(path, { method = "GET", body, user, formData, timeoutMs = 120000 } = {}) {
    if (!/^\/(?!\/)[^\\\s]*$/.test(path)) throw new Error("Đường dẫn API không hợp lệ.");
    const headers = { "ngrok-skip-browser-warning": "1" };
    if (user) headers.Authorization = "Bearer " + (await user.getIdToken());
    let payload;
    if (formData) {
      payload = formData;
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    let data = null;
    try {
      res = await fetch(baseUrl() + path, { method, headers, body: payload, signal: controller.signal });
      try { data = await res.json(); } catch (err) {
        if (err.name === "AbortError") throw err;
      }
    } catch (err) {
      throw new Error(err.name === "AbortError"
        ? "Máy chủ phản hồi quá lâu, vui lòng thử lại."
        : "Không kết nối được máy chủ AI 4 Green. Kiểm tra mạng hoặc thử lại sau.");
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const msg = (data && data.detail) || `Lỗi máy chủ (${res.status})`;
      const error = new Error(typeof msg === "string" ? msg : "Thông tin gửi lên chưa hợp lệ.");
      error.status = res.status;
      throw error;
    }
    if (data === null) throw new Error("Máy chủ trả về dữ liệu không hợp lệ.");
    return data;
  }

  AI4G.api = {
    request,

    // --- Nhận diện vật liệu ---
    // user (nếu có): tính lượt quét theo tài khoản (khách 5 lượt/ngày; đã đăng nhập không giới hạn)
    predict(file, user) {
      const fd = new FormData();
      fd.append("file", file);
      return request("/predict/", { method: "POST", formData: fd, user });
    },
    classes: (user) => request("/api/classes", { user }),
    createClass: (user, name) => request("/api/classes", { method: "POST", user, body: { name } }),
    joinClass: (user, code) => request("/api/classes/join", { method: "POST", user, body: { code } }),
    leaveClass: (user, classId) => request(`/api/classes/${encodeURIComponent(classId)}/membership`, { method: "DELETE", user }),
    removeMember: (user, classId, uid) => request(`/api/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(uid)}`, { method: "DELETE", user }),
    deleteClass: (user, classId) => request(`/api/classes/${encodeURIComponent(classId)}`, { method: "DELETE", user }),

    // --- Hồ sơ / thưởng ---
    me: (user) => request("/api/me", { user }),
    leaderboard: (user) => request("/api/leaderboard", { user }),
    setProfile: (user, profile) => request("/api/me/profile", { method: "POST", user, body: profile }),

    dailyLogin: (user) => request("/api/rewards/daily-login", { method: "POST", user }),
    rewardPost: (user, collection, id) =>
      request("/api/rewards/post", { method: "POST", user, body: { collection, id } }),
    rewardLesson: (user, collection, id) =>
      request("/api/rewards/lesson", { method: "POST", user, body: { collection, id } }),
    completeProject: (user, projectId) =>
      request(`/api/projects/${encodeURIComponent(projectId)}/complete`, { method: "POST", user }),

    // --- Cửa hàng mascot ---
    catalog: () => request("/api/shop/catalog"),
    buy: (user, itemId) => request("/api/shop/buy", { method: "POST", user, body: { item_id: itemId } }),
    equip: (user, slot, key) => request("/api/shop/equip", { method: "POST", user, body: { slot, key } }),
    personalityQuiz: () => request("/api/personality/quiz"),
    personalityResult: (user, answers, applyLook = true) =>
      request("/api/personality/result", { method: "POST", user, body: { answers, apply_look: applyLook } }),

    worksheet: (user, body) => request("/api/ai/worksheet", { method: "POST", user, body }),
    grade: (user, body) => request("/api/ai/grade", { method: "POST", user, body }),
  };

  /** Chống XSS: luôn dùng khi chèn dữ liệu người dùng vào innerHTML. */
  AI4G.escapeHtml = function (value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  /** Làm sạch HTML có định dạng (dùng DOMPurify nếu trang có nạp, không thì escape hết). */
  AI4G.sanitizeHtml = function (html) {
    if (root.DOMPurify) return root.DOMPurify.sanitize(String(html || ""));
    return AI4G.escapeHtml(html);
  };

  /** Chỉ cho phép link http(s)/data ảnh hoặc đường dẫn tương đối an toàn, chặn "javascript:". */
  AI4G.safeUrl = function (url) {
    const s = String(url || "").trim();
    if (/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(s)) return s;
    if (/^https?:\/\/[^/\\\s]/i.test(s)) return s;
    return /^(?:\.{1,2}\/|\/(?!\/))[^\\]*$/.test(s) ? s : "";
  };

  /** Nén ảnh trong trình duyệt để bài đang chờ duyệt dùng cùng quyền đọc với tài liệu Firestore. */
  AI4G.encodePhoto = async function (file, { maxChars = 120_000, maxSide = 1200 } = {}) {
    if (!file || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type) || file.size > 10 * 1024 * 1024) {
      throw new Error("Vui lòng chọn ảnh JPEG, PNG, WebP hoặc GIF tối đa 10 MB.");
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { alpha: false });
      const originalSide = Math.max(img.naturalWidth, img.naturalHeight);
      if (!originalSide || !ctx) throw new Error("Không đọc được ảnh.");
      for (let side = Math.min(originalSide, maxSide); side >= Math.min(192, originalSide); side = Math.floor(side * 0.75)) {
        canvas.width = Math.max(1, Math.round(img.naturalWidth * side / originalSide));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * side / originalSide));
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const result = canvas.toDataURL("image/jpeg", 0.78);
        if (result.length <= maxChars && result.startsWith("data:image/jpeg;base64,")) return result;
      }
      throw new Error("Ảnh quá lớn sau khi nén. Vui lòng chọn ảnh khác.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  /** Kiểm tra URL chuyển hướng phải cùng origin để chống Open Redirect. */
  AI4G.sameOriginPath = function (rawUrl, fallback = "index.html") {
    const s = String(rawUrl || "").trim();
    if (!s || s === "null" || s === "undefined") return fallback;
    try {
      const base = (root.location && root.location.origin && root.location.origin !== "null")
        ? root.location.href
        : "http://localhost/";
      const baseOrigin = new URL(base).origin;
      const parsed = new URL(s, base);
      if (!/^https?:$/i.test(parsed.protocol) || parsed.origin !== baseOrigin) return fallback;
      return (root.location && root.location.origin === baseOrigin)
        ? parsed.href
        : (parsed.pathname + parsed.search + parsed.hash);
    } catch (_) {
      return fallback;
    }
  };

  /** Chuyển mọi kiểu thời gian (Firestore Timestamp, {seconds}, epoch ms, ISO string) về milliseconds. */
  AI4G.toMillis = function (value) {
    if (value == null) return 0;
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    if (typeof value.toMillis === "function") {
      try { return Number(value.toMillis()) || 0; } catch (_) { return 0; }
    }
    if (typeof value === "object" && typeof value.seconds === "number") {
      return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return 0;
      const asNum = Number(trimmed);
      if (Number.isFinite(asNum)) return asNum;
      const parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  };

  /** Chuẩn hóa mã vật liệu (hỗ trợ quy đổi cả mã cũ ở trang Admin sang mã chuẩn YOLOv8). */
  AI4G.normalizeMaterialKey = function (name) {
    if (!name) return "";
    const k = String(name).trim().toLowerCase().replace(/[\s-]+/g, "_");
    const aliases = AI4G.MATERIAL_ALIASES || {};
    return Object.hasOwn(aliases, k) ? aliases[k] : k;
  };

  /** Lấy nhãn tiếng Việt của vật liệu từ mã chuẩn. */
  AI4G.materialLabel = function (key) {
    const norm = AI4G.normalizeMaterialKey(key);
    const map = AI4G.MATERIAL_MAP || {};
    return Object.hasOwn(map, norm) ? map[norm] : String(key || "");
  };

  /**
   * Chuẩn hóa document của collection `projects` về một cấu trúc thống nhất
   * (tương thích ngược với cả dự án cũ tạo từ Admin lẫn dự án tạo từ Cộng đồng).
   */
  AI4G.normalizeProject = function (id, raw) {
    const d = raw || {};
    const matKeys = [];
    const matQuantities = Object.create(null);
    const matDisplayFromObjects = [];

    // Đọc material_quantities nếu có sẵn
    if (d.material_quantities && typeof d.material_quantities === "object") {
      Object.entries(d.material_quantities).forEach(([k, q]) => {
        const nk = AI4G.normalizeMaterialKey(k);
        if (!nk || nk === "other") return;
        const qty = Math.max(1, parseInt(q, 10) || 1);
        matQuantities[nk] = (matQuantities[nk] || 0) + qty;
        if (!matKeys.includes(nk)) matKeys.push(nk);
      });
    }

    // Đọc mảng materials (hỗ trợ cả mảng string lẫn mảng object {key, label, quantity} cũ của Admin)
    if (Array.isArray(d.materials)) {
      d.materials.forEach((item) => {
        if (!item) return;
        if (typeof item === "string") {
          const nk = AI4G.normalizeMaterialKey(item);
          if (!nk || nk === "other") return;
          if (!matKeys.includes(nk)) matKeys.push(nk);
          if (!matQuantities[nk]) matQuantities[nk] = 1;
        } else if (typeof item === "object") {
          const rawKey = item.key || item.name || "";
          const qty = Math.max(1, parseInt(item.quantity ?? item.qty, 10) || 1);
          const label = item.label || AI4G.materialLabel(rawKey);
          if (rawKey && rawKey !== "other") {
            const nk = AI4G.normalizeMaterialKey(rawKey);
            if (nk) {
              if (!matKeys.includes(nk)) matKeys.push(nk);
              if (!(d.material_quantities && d.material_quantities[nk])) {
                matQuantities[nk] = (matQuantities[nk] || 0) + qty;
              }
            }
          }
          if (label) matDisplayFromObjects.push(qty > 1 ? `${qty} ${label}` : String(label));
        }
      });
    }

    let materialsDisplay = [];
    if (Array.isArray(d.materials_display) && d.materials_display.length > 0) {
      materialsDisplay = d.materials_display.map((x) => String(x || "")).filter(Boolean);
    } else if (matDisplayFromObjects.length > 0) {
      materialsDisplay = matDisplayFromObjects;
    } else if (matKeys.length > 0) {
      materialsDisplay = matKeys.map((k) => {
        const q = matQuantities[k] || 1;
        return `${q} ${AI4G.materialLabel(k)}`;
      });
    }

    const steps = (Array.isArray(d.steps) ? d.steps : []).map((s, idx) => {
      const text = (s && (s.text || s.description)) ? String(s.text || s.description) : "";
      return {
        order: s && s.order != null ? s.order : idx + 1,
        text,
        description: text,
        image: (s && s.image) ? String(s.image) : "",
      };
    });

    const likesArr = Array.isArray(d.likes) ? d.likes.filter((u) => typeof u === "string") : [];
    const likeCount = Array.isArray(d.likes) ? likesArr.length : (Number(d.likes) || 0);
    const timeMinutes = Math.max(1, parseInt(d.time_minutes ?? d.estimated_time, 10) || 15);
    const createdMs = AI4G.toMillis(d.created_at);
    const type = d.type || "community";

    return {
      id: String(id || d.id || ""),
      title: String(d.title || d.name || "Dự án tái chế"),
      summary: String(d.summary || d.description || ""),
      description: String(d.description || d.summary || ""),
      image_url: String(d.image_url || d.thumbnail || ""),
      difficulty: String(d.difficulty || "Trung bình"),
      time_minutes: timeMinutes,
      field: String(d.field || "Sáng tạo"),
      purpose: String(d.purpose || ""),
      content_html: String(d.content_html || ""),
      materials: matKeys,
      material_quantities: matQuantities,
      materials_display: materialsDisplay,
      steps,
      type,
      status: String(d.status || "pending"),
      is_verified: Boolean(d.is_verified || type === "system"),
      author_id: String(d.author_id || (type === "system" ? "admin" : "")),
      author_name: String(d.author_name || (type === "system" ? "AI 4 Green" : "Ẩn danh")),
      author_avatar: String(d.author_avatar || d.author_photo || ""),
      likes: likesArr,
      like_count: likeCount,
      executions: Number(d.executions) || 0,
      created_at: createdMs,
      created_at_ms: createdMs,
      reject_reason: String(d.reject_reason || ""),
    };
  };

  /**
   * Hiện thông báo nhỏ "+10 🪙" khi được thưởng. `result` là JSON backend trả về từ các API thưởng.
   */
  AI4G.showReward = function (result) {
    if (!result || !result.granted) return;
    const parts = [];
    if (result.xp_gained) parts.push(`+${result.xp_gained} XP`);
    if (result.coins_gained) parts.push(`+${result.coins_gained} Green Coin`);
    const message = parts.join(" · ") || "Đã ghi nhận";
    if (AI4G.toast) AI4G.toast({ type: "coin", title: result.label || "Phần thưởng", message });
  };
  // Gọi trong onAuthStateChanged của mỗi trang: tải hồ sơ vào AI4G.me (mọi tính năng miễn phí, không chia vai).
  AI4G.loadMe = async function (user) {
    if (!user) { AI4G.me = null; return null; }
    try { AI4G.me = await request("/api/me", { user }); return AI4G.me; }
    catch (_) { return null; } // máy chủ tạm lỗi: không chặn trang
  };
  // Khách hết lượt quét (429) → mời đăng nhập. Trả true nếu đã xử lý lỗi.
  AI4G.askLogin = async function (err, title) {
    if (!err || err.status !== 429) return false;
    const go = await AI4G.confirm({ title: title || "Đăng nhập để dùng tiếp", message: err.message, confirmText: "Đăng nhập", cancelText: "Để sau", icon: "point" });
    if (go) { sessionStorage.setItem("redirectAfterLogin", location.href); location.href = AI4G.siteUrl("login.html"); }
    return true;
  };
  AI4G.isSaved = (projectId) => !!(AI4G.me && (AI4G.me.saved || []).includes(projectId));
  // Lưu / bỏ lưu dự án vào thư viện cá nhân. Trả trạng thái mới, null nếu không đổi.
  AI4G.toggleSaved = async function (user, projectId) {
    if (!user) {
      sessionStorage.setItem("redirectAfterLogin", location.href);
      location.href = AI4G.siteUrl("login.html");
      return null;
    }
    const want = !AI4G.isSaved(projectId);
    try {
      const r = await request("/api/me/saved", { method: "POST", user, body: { project_id: projectId, saved: want } });
      if (AI4G.me) AI4G.me.saved = r.saved;
      if (AI4G.toast) AI4G.toast.success(want ? "Đã lưu vào thư viện" : "Đã bỏ lưu");
      return want;
    } catch (err) {
      if (AI4G.toast) AI4G.toast.error("Chưa lưu được", err.message);
      return null;
    }
  };
  // Ảnh đại diện: Greenie theo tính cách (nếu chọn) hoặc ảnh Google
  AI4G.avatarUrl = (me, user) => {
    const code = me && me.personality && me.personality.type;
    if (me && me.avatar === "mbti" && code) return AI4G.siteUrl(`assets/images/avatars/${code.toLowerCase()}.svg`);
    return AI4G.safeUrl((user && user.photoURL) || "") || AI4G.siteUrl("assets/images/avatars/infj.svg");
  };
})(window);
