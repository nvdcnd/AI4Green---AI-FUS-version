/**
 * AI4Green – UI dùng chung: thông báo (toast), hộp xác nhận, hộp báo.
 *
 *   AI4G.toast.success("Đã lưu giáo án")
 *   AI4G.toast.error("Lỗi kết nối", "Vui lòng thử lại sau")
 *   AI4G.toast({ type: "coin", title: "+10 Green Coin", message: "Hoàn thành dự án" })
 *   if (await AI4G.confirm({ title: "Xoá?", message: "...", danger: true })) { ... }
 *   await AI4G.alert("Nội dung", { title: "Thông báo" })
 *
 * window.alert() cũng được chuyển thành toast để không chặn trang.
 */
(function (root) {
  "use strict";
  const AI4G = (root.AI4G = root.AI4G || {});
  const SCRIPT = document.currentScript;
  const MASCOT_DIR = new URL("../../images/mascot/", SCRIPT ? SCRIPT.src : location.href).href;
  AI4G.assets = Object.assign(AI4G.assets || {}, {
    mascot: (name) => `${MASCOT_DIR}greenie${name && name !== "idle" ? "-" + name : ""}.svg`,
  });

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  function onReady(fn) {
    if (document.body) fn();
    else document.addEventListener("DOMContentLoaded", fn, { once: true });
  }

  // ---------------------------------------------------------------------------
  // TOAST
  // ---------------------------------------------------------------------------
  const ICONS = {
    success: "ri-checkbox-circle-fill",
    error: "ri-close-circle-fill",
    warning: "ri-error-warning-fill",
    info: "ri-information-fill",
    coin: "g-coin",
    loading: "ri-loader-4-line",
  };
  const TITLES = { success: "Thành công", error: "Có lỗi xảy ra", warning: "Lưu ý", info: "Thông báo", coin: "Phần thưởng" };
  const DURATION = { success: 3200, info: 3600, coin: 3600, warning: 4500, error: 5500, loading: 0 };
  const MAX_STACK = 4;
  let stack = null;

  function getStack() {
    if (stack && document.body.contains(stack)) return stack;
    stack = document.createElement("div");
    stack.className = "ai4g-toasts";
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
    return stack;
  }

  function dismiss(el) {
    if (!el || el.dataset.leaving) return;
    el.dataset.leaving = "1";
    clearTimeout(el._timer);
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 260);
  }

  function startTimer(el, ms) {
    if (!ms) return;
    el._remain = el._remain || ms;
    el._start = Date.now();
    el._timer = setTimeout(() => dismiss(el), el._remain);
    const bar = el.querySelector(".ai4g-toast__bar");
    if (bar) { bar.style.animationDuration = ms + "ms"; bar.style.animationPlayState = "running"; }
  }

  /**
   * toast(opts) | toast(message, type) | toast(type, title, message, duration)
   * opts: {type, title, message, duration, html}
   */
  function toast(a, b, c, d) {
    let o;
    if (a && typeof a === "object") o = Object.assign({}, a);
    else if (ICONS[a] && (c !== undefined || b !== undefined)) o = { type: a, title: b, message: c, duration: d };
    else o = { message: a, type: b || "info" };
    o.type = ICONS[o.type] ? o.type : "info";
    if (!o.message && o.title) { o.message = o.title; o.title = ""; }
    const duration = o.duration === undefined || o.duration === null ? DURATION[o.type] : o.duration;

    const make = () => {
      const host = getStack();
      while (host.children.length >= MAX_STACK) host.firstElementChild.remove();
      const el = document.createElement("div");
      el.className = `ai4g-toast ai4g-toast--${o.type}`;
      el.setAttribute("role", o.type === "error" ? "alert" : "status");
      const title = o.title === "" ? "" : (o.title || TITLES[o.type] || "");
      el.innerHTML = `
        <span class="ai4g-toast__icon"><i class="${ICONS[o.type]}"></i></span>
        <div class="ai4g-toast__body">
          ${title ? `<b class="ai4g-toast__title">${esc(title)}</b>` : ""}
          <span class="ai4g-toast__msg">${o.html ? o.message : esc(o.message)}</span>
        </div>
        <button type="button" class="ai4g-toast__close" aria-label="Đóng"><i class="ri-close-line"></i></button>
        ${duration ? `<span class="ai4g-toast__bar"></span>` : ""}`;
      el.querySelector(".ai4g-toast__close").onclick = () => dismiss(el);
      el.addEventListener("mouseenter", () => {
        if (!el._timer) return;
        clearTimeout(el._timer); el._timer = null;
        el._remain -= Date.now() - el._start;
        const bar = el.querySelector(".ai4g-toast__bar"); if (bar) bar.style.animationPlayState = "paused";
      });
      el.addEventListener("mouseleave", () => {
        if (el._timer || !duration || el.dataset.leaving) return;
        el._start = Date.now(); el._timer = setTimeout(() => dismiss(el), Math.max(800, el._remain));
        const bar = el.querySelector(".ai4g-toast__bar"); if (bar) bar.style.animationPlayState = "running";
      });
      host.appendChild(el);
      startTimer(el, duration);
      return el;
    };
    let handle = null;
    if (document.body) handle = make(); else onReady(() => { handle = make(); });
    return {
      el: () => handle,
      close: () => dismiss(handle),
      update: (msg, type) => {
        if (!handle) return;
        if (type && ICONS[type]) {
          handle.className = `ai4g-toast ai4g-toast--${type}`;
          handle.querySelector(".ai4g-toast__icon i").className = ICONS[type];
          if (DURATION[type]) startTimer(handle, DURATION[type]);
        }
        if (msg != null) handle.querySelector(".ai4g-toast__msg").textContent = msg;
      },
    };
  }
  ["success", "error", "warning", "info", "coin", "loading"].forEach((t) => {
    toast[t] = (title, message, duration) =>
      message === undefined || message === null
        ? toast({ type: t, message: title, duration })
        : toast({ type: t, title, message, duration });
  });
  toast.dismissAll = () => stack && [...stack.children].forEach(dismiss);
  AI4G.toast = toast;

  // ---------------------------------------------------------------------------
  // HỘP THOẠI: confirm / alert
  // ---------------------------------------------------------------------------
  function dialog(opts) {
    const o = Object.assign({
      title: "Xác nhận", message: "", confirmText: "Đồng ý", cancelText: "Huỷ",
      danger: false, icon: null, showCancel: true,
    }, typeof opts === "string" ? { message: opts } : opts || {});
    const pose = o.icon || (o.danger ? "think" : "wave");

    return new Promise((resolve) => {
      onReady(() => {
        const prevFocus = document.activeElement;
        const wrap = document.createElement("div");
        wrap.className = "ai4g-dialog";
        wrap.innerHTML = `
          <div class="ai4g-dialog__backdrop" data-close></div>
          <div class="ai4g-dialog__card ${o.danger ? "is-danger" : ""}" role="dialog" aria-modal="true" aria-labelledby="ai4gDlgTitle">
            <img class="ai4g-dialog__mascot" src="${AI4G.assets.mascot(pose)}" alt="" width="84" height="100">
            <h2 id="ai4gDlgTitle" class="ai4g-dialog__title">${esc(o.title)}</h2>
            ${o.message ? `<p class="ai4g-dialog__msg">${esc(o.message)}</p>` : ""}
            <div class="ai4g-dialog__actions">
              ${o.showCancel ? `<button type="button" class="ai4g-btn ai4g-btn--ghost" data-act="cancel">${esc(o.cancelText)}</button>` : ""}
              <button type="button" class="ai4g-btn ${o.danger ? "ai4g-btn--danger" : "ai4g-btn--primary"}" data-act="ok">${esc(o.confirmText)}</button>
            </div>
          </div>`;
        const close = (val) => {
          document.removeEventListener("keydown", onKey, true);
          wrap.classList.add("is-leaving");
          setTimeout(() => wrap.remove(), 180);
          if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (_) {}
          resolve(val);
        };
        const onKey = (e) => {
          if (e.key === "Escape") { e.preventDefault(); close(false); }
          else if (e.key === "Tab") {
            const f = wrap.querySelectorAll("button");
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        };
        wrap.addEventListener("click", (e) => {
          const act = e.target.closest("[data-act]");
          if (act) close(act.dataset.act === "ok");
          else if (e.target.hasAttribute("data-close")) close(false);
        });
        document.addEventListener("keydown", onKey, true);
        document.body.appendChild(wrap);
        setTimeout(() => wrap.querySelector('[data-act="ok"]').focus(), 30);
      });
    });
  }
  AI4G.confirm = (opts) => dialog(opts);
  AI4G.alert = (message, opts) => dialog(Object.assign({ title: "Thông báo", message, confirmText: "Đã hiểu", showCancel: false }, opts || {}));

  // window.alert → toast (không chặn trang, nhìn đồng bộ)
  const nativeAlert = root.alert ? root.alert.bind(root) : null;
  function guessType(msg) {
    const m = String(msg).toLowerCase();
    if (/lỗi|thất bại|không thể|không ghi nhận|error|failed/.test(m)) return "error";
    if (/vui lòng|phải|quá lớn|không tồn tại|không có quyền|chưa/.test(m)) return "warning";
    if (/thành công|đã |tuyệt vời|🎉|✨|✅/.test(m)) return "success";
    return "info";
  }
  root.alert = function (msg) {
    try { toast({ type: guessType(msg), message: String(msg == null ? "" : msg) }); }
    catch (_) { if (nativeAlert) nativeAlert(msg); }
  };
  AI4G.nativeAlert = nativeAlert;

  const SITE = new URL("../../../", SCRIPT ? SCRIPT.src : location.href);
  AI4G.siteUrl = (path) => new URL(path, SITE).href;

  // ---------------------------------------------------------------------------
  // Đánh dấu link điều hướng đang mở
  // ---------------------------------------------------------------------------
  onReady(() => {
    const page = document.documentElement.dataset.page;
    document.querySelectorAll(".ai4g-nav__links a[data-nav]").forEach((a) => {
      if (a.dataset.nav === page) a.setAttribute("aria-current", "page");
    });
  });
})(window);
