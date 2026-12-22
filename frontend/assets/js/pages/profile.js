/**
 * Trang "Greenie của tôi": hồ sơ, Green Coin và cửa hàng mascot.
 *
 * Dữ liệu:
 *   - Danh mục + giá:  GET  /api/shop/catalog   (backend/ai4green/domain/economy.py)
 *   - XP/coin/đồ:      POST /api/rewards/daily-login (đồng thời nhận quà chào mừng/thưởng ngày)
 *   - Mua / mặc đồ:    POST /api/shop/buy, /api/shop/equip
 * Hình vẽ mascot:     assets/js/core/mascot.js
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const { config, api, escapeHtml: esc, safeUrl, showReward, Mascot } = window.AI4G;
const auth = getAuth(initializeApp(config.firebase));

const SLOT_LABELS = {
  skin: { name: "Màu thân", icon: "ri-palette-line" },
  expression: { name: "Biểu cảm", icon: "ri-emotion-laugh-line" },
  eyewear: { name: "Kính", icon: "ri-glasses-2-line" },
  hat: { name: "Mũ", icon: "ri-vip-crown-2-line" },
  accessory: { name: "Phụ kiện", icon: "ri-magic-line" },
};
const RARITY_LABELS = { free: "Miễn phí", common: "Thường", rare: "Hiếm", epic: "Sử thi", legendary: "Huyền thoại" };
const REWARD_ICONS = {
  welcome: "ri-gift-line", daily_login: "ri-calendar-check-line", project_completed: "ri-recycle-line",
  project_post: "ri-share-forward-line", quick_post: "ri-camera-line", lesson_saved: "ri-book-open-line",
};

const state = {
  user: null,
  catalog: null,   // { slots, items, rewards, default_look }
  me: null,        // { xp, coins, ownedItems, mascot }
  slot: "expression",
  preview: null,   // look đang thử (null = đang mặc đồ thật)
  ownedOnly: false,
  busy: false,
};

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Khởi động
// ---------------------------------------------------------------------------
$("gateMascot").innerHTML = Mascot.render({ expression: "wink", hat: "sprout", accessory: "flag" });

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  window.AI4G.loadMe(user);
  if (!user) {
    show("loginGate"); hide("app"); hide("logoutBtn");
    return;
  }
  hide("loginGate"); show("logoutBtn");
  try {
    const [catalog, login] = await Promise.all([api.catalog(), api.dailyLogin(user)]);
    state.catalog = catalog;
    state.me = login.state;
    show("app"); hide("errorBanner");
    renderAll();
    showReward(login.welcome);
    setTimeout(() => showReward(login.daily), login.welcome && login.welcome.granted ? 3600 : 0);
  } catch (err) {
    showError(`Không tải được cửa hàng: ${err.message}`);
  }
});

$("loginBtn").addEventListener("click", () => {
  sessionStorage.setItem("redirectAfterLogin", location.href);
  location.href = "../login.html";
});
$("logoutBtn").addEventListener("click", () => signOut(auth).then(() => location.reload()));
$("resetPreviewBtn").addEventListener("click", () => { state.preview = null; renderMascot(); });
$("ownedOnly").addEventListener("change", (e) => { state.ownedOnly = e.target.checked; renderGrid(); });
$("buyCancel").addEventListener("click", closeModal);
$("buyModal").addEventListener("click", (e) => { if (e.target.id === "buyModal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); closeQuiz(); } });

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function renderAll() {
  renderProfile();
  renderMascot();
  renderPersona();
  renderEarnList();
  renderTabs();
  renderGrid();
}

function renderProfile() {
  const { user, me, catalog } = state;
  AI4G.me = { ...(AI4G.me || {}), ...me };
  $("avatar").src = AI4G.avatarUrl(AI4G.me, user);
  $("displayName").textContent = me.displayName || user.displayName || "Người dùng";
  renderLibrary();
  $("walletCoins").textContent = me.coins.toLocaleString("vi-VN");
  $("level").textContent = Math.floor(me.xp / 100) + 1;
  $("xpText").textContent = `${me.xp} XP · còn ${100 - (me.xp % 100)} XP lên cấp`;
  $("xpBar").style.width = `${me.xp % 100}%`;
  $("coins").textContent = me.coins.toLocaleString("vi-VN");
  const total = catalog.items.length;
  const owned = catalog.items.filter((i) => me.ownedItems.includes(i.id)).length;
  $("collection").textContent = `${owned}/${total}`;
}

// Thư viện cá nhân: dự án đã bấm ♥ Lưu → mở hướng dẫn 3D hoặc flashcard
function renderLibrary() {
  const saved = (AI4G.me.saved || []).filter((id) => AI4G.guides3d && AI4G.guides3d[id]);
  $("libList").innerHTML = saved.length ? saved.map((id) => `<div class="lib-item">
      <a href="../huong-dan-3d/du-an.html?id=${encodeURIComponent(id)}"><i class="ri-box-3-line"></i> ${esc(AI4G.guides3d[id].title)}</a>
      <a class="lib-fc" href="../huong-dan-3d/the-on-tap.html?id=${encodeURIComponent(id)}" title="Flashcard ôn tập" aria-label="Flashcard ${esc(AI4G.guides3d[id].title)}"><i class="ri-stack-line"></i></a>
    </div>`).join("")
    : `<p class="lib-empty">Bấm <b>♥ Lưu</b> ở hướng dẫn dự án để cất vào đây.</p>`;
}

function renderMascot() {
  const look = state.preview || state.me.mascot;
  $("bigMascot").innerHTML = Mascot.render(look, { title: "Greenie của bạn" });
  $("tryOnChip").classList.toggle("hidden", !state.preview);
}

function renderEarnList() {
  const rewards = state.catalog.rewards;
  const order = ["project_completed", "project_post", "lesson_saved", "quick_post", "daily_login", "welcome"];
  $("earnList").innerHTML = order.filter((k) => rewards[k]).map((k) => {
    const r = rewards[k];
    const cap = k === "welcome" ? "1 lần" : r.daily_cap ? `tối đa ${r.daily_cap}/ngày` : "";
    return `<li>
      <i class="${REWARD_ICONS[k] || "ri-star-line"}"></i>
      <span class="earn-name">${esc(r.label)}<small>${cap}</small></span>
      <b>+${r.coins} <i class="g-coin" aria-hidden="true"></i></b>
    </li>`;
  }).join("");
}

function renderTabs() {
  $("slotTabs").innerHTML = state.catalog.slots.map((slot) => {
    const meta = SLOT_LABELS[slot] || { name: slot, icon: "ri-star-line" };
    const active = slot === state.slot;
    return `<button type="button" role="tab" aria-selected="${active}" class="tab ${active ? "active" : ""}" data-slot="${slot}">
      <i class="${meta.icon}"></i> ${meta.name}
    </button>`;
  }).join("");
  $("slotTabs").querySelectorAll(".tab").forEach((btn) =>
    btn.addEventListener("click", () => { state.slot = btn.dataset.slot; renderTabs(); renderGrid(); }));
}

function itemStatus(item) {
  const { me } = state;
  if (me.mascot[item.slot] === item.key) return "equipped";
  if (me.ownedItems.includes(item.id)) return "owned";
  return me.coins >= item.price ? "buyable" : "locked";
}

function personaLook() {
  const code = state.me.personality && state.me.personality.type;
  return (code && Mascot.AVATARS[code]) || {};
}

function renderGrid() {
  const { me, catalog } = state;
  const mine = personaLook();
  const rank = { equipped: 0, owned: 1, buyable: 2, locked: 3 };
  let items = catalog.items.filter((i) => i.slot === state.slot)
    .sort((a, b) => (rank[itemStatus(a)] - rank[itemStatus(b)]) || (a.price - b.price));
  if (state.ownedOnly) items = items.filter((i) => me.ownedItems.includes(i.id));
  if (!items.length) {
    $("itemGrid").innerHTML = `<p class="empty">Bạn chưa có món nào ở mục này. Tái chế để kiếm coin nhé!</p>`;
    return;
  }

  $("itemGrid").innerHTML = items.map((item) => {
    const status = itemStatus(item);
    const look = { ...me.mascot, [item.slot]: item.key };
    let action;
    if (status === "equipped") action = `<span class="btn-state equipped"><i class="ri-check-line"></i> Đang dùng</span>`;
    else if (status === "owned") action = `<button type="button" class="btn-state equip" data-action="equip">Dùng</button>`;
    else if (status === "buyable") action = `<button type="button" class="btn-state buy" data-action="buy"><i class="g-coin" aria-hidden="true"></i> ${item.price}</button>`;
    else action = `<span class="btn-state locked" title="Cần thêm ${item.price - me.coins} coin"><i class="ri-lock-line" aria-hidden="true"></i> ${item.price}</span>
      <span class="need-bar" aria-label="Đã có ${me.coins}/${item.price} coin"><i style="width:${Math.min(100, Math.round(me.coins / item.price * 100))}%"></i></span>`;
    const forYou = mine[item.slot] === item.key && item.price > 0 ? `<span class="for-you"><i class="ri-heart-3-fill"></i> Hợp em</span>` : "";

    return `<article class="item ${status} rarity-${item.rarity}" role="listitem" tabindex="0" data-id="${esc(item.id)}"
        aria-label="${esc(item.name)}, ${RARITY_LABELS[item.rarity] || ""}">
      <span class="rarity">${RARITY_LABELS[item.rarity] || item.rarity}</span>${forYou}
      <div class="item-mascot">${Mascot.render(look, { title: item.name })}</div>
      <h4>${esc(item.name)}</h4>
      ${item.description ? `<p>${esc(item.description)}</p>` : ""}
      ${action}
    </article>`;
  }).join("");

  $("itemGrid").querySelectorAll(".item").forEach((card) => {
    const item = catalog.items.find((i) => i.id === card.dataset.id);
    const preview = () => {
      state.preview = { ...state.me.mascot, [item.slot]: item.key };
      renderMascot();
    };
    card.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (action === "buy") return openBuy(item);
      if (action === "equip") return equip(item);
      preview();
    });
    card.addEventListener("keydown", (e) => { if (e.key === "Enter") preview(); });
  });
}

// ---------------------------------------------------------------------------
// Hành động
// ---------------------------------------------------------------------------
let pendingItem = null;

function openBuy(item) {
  pendingItem = item;
  $("buyMascot").innerHTML = Mascot.render({ ...state.me.mascot, [item.slot]: item.key });
  $("buyTitle").textContent = `Mua “${item.name}”?`;
  $("buyText").innerHTML = `Giá <b><i class="g-coin" aria-hidden="true"></i> ${item.price}</b> · Sau khi mua còn <b><i class="g-coin" aria-hidden="true"></i> ${state.me.coins - item.price}</b>.<br>Greenie sẽ mặc ngay món này.`;
  show("buyModal");
  $("buyConfirm").focus();
}

function closeModal() {
  hide("buyModal");
  pendingItem = null;
}

$("buyConfirm").addEventListener("click", async () => {
  if (!pendingItem || state.busy) return;
  const item = pendingItem;
  state.busy = true;
  $("buyConfirm").disabled = true;
  try {
    state.me = await api.buy(state.user, item.id);
    state.preview = null;
    closeModal();
    renderAll();
    celebrate();
    toast(`Đã mua “${item.name}”! Greenie trông thật tuyệt 🎉`);
  } catch (err) {
    toast(err.message, true);
  } finally {
    state.busy = false;
    $("buyConfirm").disabled = false;
  }
});

async function equip(item) {
  if (state.busy) return;
  state.busy = true;
  try {
    state.me = await api.equip(state.user, item.slot, item.key);
    state.preview = null;
    renderAll();
    toast(`Greenie đã đổi sang “${item.name}”`);
  } catch (err) {
    toast(err.message, true);
  } finally {
    state.busy = false;
  }
}

// ---------------------------------------------------------------------------
// Tiện ích giao diện
// ---------------------------------------------------------------------------
function show(id) { $(id).classList.remove("hidden"); }
function hide(id) { $(id).classList.add("hidden"); }

function showError(message) {
  $("errorBanner").innerHTML = `<i class="ri-wifi-off-line"></i> ${esc(message)}
    <button type="button" onclick="location.reload()">Thử lại</button>`;
  show("errorBanner");
}

function toast(message, isError = false) {
  AI4G.toast({ type: isError ? "error" : "success", message });
}

function celebrate() {
  const stage = document.querySelector(".stage");
  const colors = ["#FFD23F", "#27ae60", "#FF6B9A", "#3A86FF", "#9D4EDD"];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement("span");
    p.className = "confetti";
    p.style.left = `${10 + Math.random() * 80}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.3}s`;
    p.style.setProperty("--drift", `${(Math.random() - 0.5) * 160}px`);
    stage.appendChild(p);
    setTimeout(() => p.remove(), 1600);
  }
  const mascot = $("bigMascot");
  mascot.classList.remove("bounce");
  void mascot.offsetWidth;
  mascot.classList.add("bounce");
}

// ---------------------------------------------------------------------------
// Greenie theo tính cách (16 nhóm – dựa trên MBTI, mang tính giải trí)
// ---------------------------------------------------------------------------
const quiz = { data: null, answers: {}, index: 0, sending: false };
const AXIS_LABELS = {
  E: ["Hướng ngoại", "Hướng nội"], S: ["Thực tế", "Trực giác"],
  T: ["Lý trí", "Cảm xúc"], J: ["Nguyên tắc", "Linh hoạt"],
};
const AXIS_PAIRS = { E: "I", S: "N", T: "F", J: "P" };

async function loadQuiz() {
  if (!quiz.data) quiz.data = await api.personalityQuiz();
  return quiz.data;
}

async function renderPersona() {
  const box = $("personaCard");
  const p = state.me && state.me.personality;
  if (!p) {
    box.innerHTML = `
      <div class="persona-empty">
        <img src="../assets/images/mascot/greenie-think.svg" alt="" width="72" height="88">
        <div>
          <span class="persona-kicker">Mới · 12 câu · 2 phút</span>
          <h3>Greenie của bạn thuộc kiểu nào?</h3>
          <p>Làm trắc nghiệm 16 tính cách để nhận Greenie hợp gu và <b>1 vật phẩm đặc trưng miễn phí</b>.</p>
          <button type="button" class="primary-btn" data-quiz-start><i class="ri-sparkling-2-line"></i> Khám phá ngay</button>
        </div>
      </div>`;
    return;
  }
  box.innerHTML = `<div class="persona-skeleton"><span class="ai4g-skeleton" style="height:18px;width:40%"></span><span class="ai4g-skeleton" style="height:14px;width:80%"></span></div>`;
  let data;
  try { data = await loadQuiz(); } catch (err) { box.innerHTML = ""; return; }
  const per = data.personas[p.type];
  if (!per) { box.innerHTML = ""; return; }
  box.style.setProperty("--persona", per.color);
  box.innerHTML = `
    <div class="persona-head">
      <span class="persona-code">${esc(per.code)}</span>
      <div>
        <span class="persona-group">${esc(per.group_name)}</span>
        <h3>${esc(per.name)}</h3>
      </div>
    </div>
    <p class="persona-tagline">“${esc(per.tagline)}”</p>
    <div class="persona-axes">${renderAxes(p.percent)}</div>
    <div class="persona-chips">${per.strengths.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
    <div class="persona-row"><i class="ri-recycle-line"></i><span><b>Hợp với:</b> ${esc(per.eco_style)}</span></div>
    <div class="persona-row"><i class="ri-lightbulb-flash-line"></i><span>${esc(per.tip)}</span></div>
    <div class="persona-actions">
      <button type="button" class="ghost-btn" data-persona-look><i class="ri-t-shirt-air-line"></i> Thử bộ đồ gợi ý</button>
      <button type="button" class="ghost-btn" data-quiz-start><i class="ri-refresh-line"></i> Làm lại</button>
    </div>`;
}

function renderAxes(percent) {
  return Object.keys(AXIS_PAIRS).map((a) => {
    const v = Number(percent && percent[a] != null ? percent[a] : 50);
    const left = v >= 50;
    return `<div class="axis">
      <span class="${left ? "on" : ""}">${AXIS_LABELS[a][0]}</span>
      <div class="axis-track"><i style="${left ? `right:50%;width:${v - 50}%` : `left:50%;width:${50 - v}%`}"></i></div>
      <span class="${left ? "" : "on"}">${AXIS_LABELS[a][1]}</span>
    </div>`;
  }).join("");
}

$("personaCard").addEventListener("click", async (e) => {
  if (e.target.closest("[data-quiz-start]")) openQuiz();
  if (e.target.closest("[data-persona-look]")) {
    const data = await loadQuiz();
    const per = data.personas[state.me.personality.type];
    state.preview = { ...state.me.mascot, ...per.look };
    renderMascot();
    AI4G.toast.info("Đang thử bộ đồ gợi ý", "Món nào chưa có thì bạn có thể mua trong cửa hàng.");
    document.querySelector(".stage").scrollIntoView({ behavior: "smooth", block: "center" });
  }
});

async function openQuiz() {
  quiz.answers = {}; quiz.index = 0;
  show("quizModal");
  $("quizBody").innerHTML = `<div class="quiz-loading"><span class="ai4g-spinner"></span> Đang tải câu hỏi…</div>`;
  try {
    await loadQuiz();
    renderQuestion();
  } catch (err) {
    closeQuiz();
    toast(`Không tải được trắc nghiệm: ${err.message}`, true);
  }
}

function closeQuiz() {
  if (quiz.sending) return;
  hide("quizModal");
}
$("quizClose").addEventListener("click", closeQuiz);
$("quizModal").addEventListener("click", (e) => { if (e.target.id === "quizModal") closeQuiz(); });

function renderQuestion() {
  const qs = quiz.data.questions;
  const q = qs[quiz.index];
  const pct = Math.round((quiz.index / qs.length) * 100);
  $("quizBody").innerHTML = `
    <div class="quiz-top">
      <span id="quizTitle" class="quiz-step">Câu ${quiz.index + 1}/${qs.length}</span>
      <div class="quiz-progress"><i style="width:${pct}%"></i></div>
    </div>
    <div class="quiz-mascot">${Mascot.render({ ...state.me.mascot }, { pose: quiz.index % 2 ? "think" : "point" })}</div>
    <h3 class="quiz-q">${esc(q.text)}</h3>
    <div class="quiz-options">
      ${q.options.map((o, i) => `<button type="button" class="quiz-opt ${quiz.answers[q.id] === i ? "picked" : ""}" data-opt="${i}">
        <span class="quiz-letter">${i ? "B" : "A"}</span><span>${esc(o.text)}</span></button>`).join("")}
    </div>
    <div class="quiz-nav">
      <button type="button" class="ghost-btn" data-back ${quiz.index === 0 ? "disabled" : ""}><i class="ri-arrow-left-line"></i> Câu trước</button>
      <small>${esc(quiz.data.disclaimer)}</small>
    </div>`;
  const first = $("quizBody").querySelector(".quiz-opt");
  if (first) first.focus();
}

$("quizBody").addEventListener("click", async (e) => {
  const opt = e.target.closest("[data-opt]");
  if (opt && !quiz.sending) {
    const q = quiz.data.questions[quiz.index];
    quiz.answers[q.id] = Number(opt.dataset.opt);
    opt.classList.add("picked");
    if (quiz.index < quiz.data.questions.length - 1) {
      setTimeout(() => { quiz.index++; renderQuestion(); }, 160);
    } else {
      submitQuiz();
    }
  }
  if (e.target.closest("[data-back]") && quiz.index > 0) { quiz.index--; renderQuestion(); }
  if (e.target.closest("[data-quiz-done]")) closeQuiz();
});

async function submitQuiz() {
  quiz.sending = true;
  $("quizBody").innerHTML = `<div class="quiz-loading"><span class="ai4g-spinner"></span> Greenie đang phân tích tính cách của bạn…</div>`;
  try {
    const res = await api.personalityResult(state.user, quiz.answers, true);
    state.me = res.state;
    state.preview = null;
    quiz.sending = false;
    renderAll();
    renderResult(res);
    celebrate();
  } catch (err) {
    quiz.sending = false;
    renderQuestion();
    toast(err.message, true);
  }
}

function renderResult(res) {
  const per = res.persona;
  $("quizBody").innerHTML = `
    <div class="quiz-result" style="--persona:${per.color}">
      <span class="persona-group">${esc(per.group_name)}</span>
      <div class="quiz-result-mascot">${Mascot.render(state.me.mascot, { pose: "cheer", title: per.name })}</div>
      <span class="persona-code big">${esc(per.code)}</span>
      <h3>${esc(per.name)}</h3>
      <p class="persona-tagline">“${esc(per.tagline)}”</p>
      <p>${esc(per.description)}</p>
      ${res.gifted ? `<div class="quiz-gift"><i class="ri-gift-2-line"></i> Bạn được tặng <b>${esc(per.signature_item.name)}</b> – Greenie đã mặc luôn!</div>` : ""}
      <button type="button" class="primary-btn" data-quiz-done><i class="ri-check-line"></i> Tuyệt vời!</button>
    </div>`;
}
