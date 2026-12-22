/**
 * AI4Green – màn hình chờ dùng chung.
 *
 *   AI4GLoading.show({ message: "Đang phân tích ảnh", subMessage: "...", showProgress: true })
 *   AI4GLoading.updateProgress(60)
 *   AI4GLoading.hide()
 *   AI4GLoading.showSection("#list") / hideSection("#list")
 *   AI4GLoading.showButton(btn, "Đang lưu…") / hideButton(btn)
 *
 * Thẻ <script ... data-auto-page-load> sẽ hiện màn chờ khi trang tải chậm
 * (chỉ hiện nếu quá 300 ms để không bị "nháy").
 */
(function () {
  "use strict";

  const SCRIPT = document.currentScript;
  const MASCOT = new URL("../../images/mascot/greenie-loading.svg", SCRIPT ? SCRIPT.src : location.href).href;
  const CFG = {
    message: "Đang tải",
    subMessage: "Greenie đang chuẩn bị mọi thứ cho bạn…",
    showDelay: 300,      // chỉ hiện nếu việc chờ kéo dài hơn mức này
    minVisible: 450,     // đã hiện thì giữ tối thiểu chừng này cho khỏi giật
  };
  const TIPS = [
    "Mẹo: rửa sạch chai nhựa trước khi tái chế nhé!",
    "Mẹo: chụp ảnh nơi đủ sáng để AI nhận diện chính xác hơn.",
    "Mỗi dự án hoàn thành sẽ được cộng Green Coin.",
    "Dùng Green Coin để mua phụ kiện cho Greenie.",
  ];

  let el = null, count = 0, shownAt = 0, showTimer = null, visible = false;

  function build() {
    if (el) return el;
    el = document.createElement("div");
    el.className = "ai4g-loader";
    el.id = "ai4gLoading";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.innerHTML = `
      <div class="ai4g-loader__card">
        <div class="ai4g-loader__stage">
          <svg class="ai4g-loader__ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="54" class="track"/>
            <circle cx="60" cy="60" r="54" class="arc"/>
          </svg>
          <img class="ai4g-loader__mascot" src="${MASCOT}" alt="" width="78" height="94">
        </div>
        <div class="ai4g-loader__title">${CFG.message}<span class="ai4g-loader__dots"><i></i><i></i><i></i></span></div>
        <div class="ai4g-loader__sub">${CFG.subMessage}</div>
        <div class="ai4g-loader__progress"><span></span></div>
      </div>`;
    (document.body || document.documentElement).appendChild(el);
    return el;
  }

  function setText(o) {
    build();
    el.querySelector(".ai4g-loader__title").firstChild.nodeValue = o.message || CFG.message;
    el.querySelector(".ai4g-loader__sub").textContent =
      o.subMessage || (o.tip ? TIPS[Math.floor(Math.random() * TIPS.length)] : CFG.subMessage);
    el.classList.toggle("with-progress", !!o.showProgress);
    if (typeof o.progress === "number") updateProgress(o.progress);
  }

  function reveal() {
    showTimer = null;
    if (count === 0) return;
    build().classList.add("active");
    document.documentElement.classList.add("ai4g-loading-active");
    shownAt = Date.now();
    visible = true;
  }

  function showLoading(options) {
    const o = options || {};
    count++;
    setText(o);
    if (visible || showTimer) return;
    if (o.immediate) reveal();
    else showTimer = setTimeout(reveal, o.delay != null ? o.delay : CFG.showDelay);
  }

  function hideLoading(force) {
    if (count === 0 && !visible && !showTimer) return;
    count = force ? 0 : Math.max(0, count - 1);
    if (count > 0) return;
    if (showTimer) { clearTimeout(showTimer); showTimer = null; }
    if (!visible) return;
    const wait = Math.max(0, CFG.minVisible - (Date.now() - shownAt));
    setTimeout(() => {
      if (count > 0) return;
      el.classList.remove("active");
      document.documentElement.classList.remove("ai4g-loading-active");
      visible = false;
      setTimeout(() => { if (!visible) updateProgress(0); }, 300);
    }, wait);
  }

  function updateProgress(percent) {
    build();
    const bar = el.querySelector(".ai4g-loader__progress span");
    bar.style.width = Math.min(100, Math.max(0, percent)) + "%";
  }

  const $el = (t) => (typeof t === "string" ? document.querySelector(t) : t);

  function showSectionLoading(target, options) {
    const node = $el(target);
    if (!node || node.querySelector(":scope > .ai4g-section-loader")) return;
    if (getComputedStyle(node).position === "static") node.style.position = "relative";
    node.classList.add("section-loading");
    const s = document.createElement("div");
    s.className = "ai4g-section-loader";
    s.innerHTML = `<span class="ai4g-spinner"></span><span>${(options && options.message) || "Đang tải…"}</span>`;
    node.appendChild(s);
  }

  function hideSectionLoading(target) {
    const node = $el(target);
    if (!node) return;
    node.classList.remove("section-loading");
    node.querySelectorAll(":scope > .ai4g-section-loader").forEach((n) => n.remove());
  }

  function showButtonLoading(button, text) {
    const btn = $el(button);
    if (!btn || btn.classList.contains("btn-loading")) return;
    btn.dataset.originalHtml = btn.innerHTML;
    btn.classList.add("btn-loading");
    btn.disabled = true;
    btn.innerHTML = `<span class="ai4g-spinner ai4g-spinner--sm"></span><span>${text || "Đang xử lý…"}</span>`;
  }

  function hideButtonLoading(button) {
    const btn = $el(button);
    if (!btn || !btn.classList.contains("btn-loading")) return;
    btn.classList.remove("btn-loading");
    btn.disabled = false;
    if (btn.dataset.originalHtml != null) {
      btn.innerHTML = btn.dataset.originalHtml;
      delete btn.dataset.originalHtml;
    }
  }

  async function fetchWithLoading(url, options, loadingOptions) {
    showLoading(loadingOptions);
    try { return await fetch(url, options); } finally { hideLoading(); }
  }

  // Màn chờ khi tải trang
  if (SCRIPT && SCRIPT.hasAttribute("data-auto-page-load") && document.readyState !== "complete") {
    const start = () => showLoading({ message: "Đang tải trang", tip: true });
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
    const done = () => hideLoading(true);
    window.addEventListener("load", done, { once: true });
    setTimeout(done, 8000); // phòng khi một tài nguyên ngoài treo
  }

  window.AI4GLoading = {
    show: showLoading,
    hide: hideLoading,
    updateProgress,
    showSection: showSectionLoading,
    hideSection: hideSectionLoading,
    showButton: showButtonLoading,
    hideButton: hideButtonLoading,
    fetchWithLoading,
    init: build,
  };
  window.AI4G = window.AI4G || {};
  window.AI4G.loading = window.AI4GLoading;
  window.showLoading = showLoading;
  window.hideLoading = hideLoading;
})();
