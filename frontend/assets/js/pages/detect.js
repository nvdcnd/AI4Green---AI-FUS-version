import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getFirestore, collection, query, getDocs, limit, orderBy, where } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

// Tiện ích dùng chung (assets/js/core/api.js)
const { api, escapeHtml: esc, safeUrl, showReward, normalizeMaterialKey, normalizeProject, MATERIAL_MAP: MATERIAL_VI_MAP, catalog, recommend, taste } = window.AI4G;

// =============================
// 1. CẤU HÌNH & KHỞI TẠO
// =============================
const CONFIG = {
    // Địa chỉ backend sửa trong assets/js/core/config.js
    // Đường dẫn từ /detect sang /community
    COMMUNITY_URL: "../community/index.html",

    FIREBASE: window.AI4G.config.firebase,
};

const app = initializeApp(CONFIG.FIREBASE);
const db = getFirestore(app);
const auth = getAuth(app);

// Người dùng đang đăng nhập (nếu có) — để cộng Green Coin khi hoàn thành dự án
let currentUser = null;
onAuthStateChanged(auth, (user) => { currentUser = user; window.AI4G.loadMe(user); });

// Chỉ nhúng video từ các nguồn tin cậy (chặn mã độc trong trường iframe)
const EMBED_HOSTS = ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "drive.google.com", "www.canva.com", "player.vimeo.com"];
function safeEmbed(iframeHtml) {
    const m = String(iframeHtml || "").match(/src=["']([^"']+)["']/i);
    if (!m) return "";
    try {
        const url = new URL(m[1]);
        if (url.protocol !== "https:" || !EMBED_HOSTS.includes(url.hostname)) return "";
        return `<iframe src="${esc(url.href)}" width="100%" height="100%" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    } catch (_) {
        return "";
    }
}

// =============================
// TOAST NOTIFICATION SYSTEM
// =============================
// Dùng hệ thông báo chung AI4G.toast (assets/js/core/ui.js)
const toast = {
    show: (type, title, message, duration) => AI4G.toast(type, title, message, duration),
    success: (title, message, duration) => AI4G.toast.success(title, message, duration),
    error: (title, message, duration) => AI4G.toast.error(title, message, duration),
    warning: (title, message, duration) => AI4G.toast.warning(title, message, duration),
    info: (title, message, duration) => AI4G.toast.info(title, message, duration),
};

const BUY_NEW_ITEMS = ["que_xien", "bong_bay", "battery", "light_bulb", "pin", "dao", "keo", "kéo"];

// DOM Elements
const dom = {
    screens: {
        upload: document.getElementById("screenUpload"),
        dashboard: document.getElementById("screenDashboard"),
        guide: document.getElementById("screenGuide")
    },
    steps: {
        upload: document.getElementById("stepUpload"),
        dashboard: document.getElementById("stepDashboard"),
        guide: document.getElementById("stepGuide")
    },
    buttons: {
        pickImage: document.getElementById("pickImageButton"),
        detect: document.getElementById("detectButton"),
        backUpload: document.getElementById("backToUpload"),
        backDashboard: document.getElementById("backToDashboard"),
        manualAdd: document.getElementById("manualMaterialAddBtn"),
        showSuggestions: document.getElementById("btnShowSuggestions"),
        finishProject: document.getElementById("btnFinishProject"),

    },
    inputs: {
        file: document.getElementById("fileInput"),
        manualSelect: document.getElementById("manualMaterialSelect"),
        manualQty: document.getElementById("manualMaterialQty"),
        filterDiff: document.getElementById("filterDifficulty"),
        filterField: document.getElementById("filterField"),
        filterPurpose: document.getElementById("filterPurpose"),
        filterGoal: document.getElementById("filterGoal"),
        filterAge: document.getElementById("filterAge"),
        filterSafe: document.getElementById("filterSafe")
    },
    display: {
        statusDot: document.getElementById("statusDot"), statusText: document.getElementById("statusText"),
        materialTable: document.getElementById("materialTableBody"),
        projectList: document.getElementById("projectList"), projectSummary: document.getElementById("projectSummary"),
        guideTitle: document.getElementById("guideTitle"), guideMedia: document.getElementById("guideMediaContainer"),
        guideTime: document.getElementById("guideTimeDisplay"), guideDiff: document.getElementById("guideDiffDisplay"),
        guideMaterials: document.getElementById("guideMaterials"), guideSafety: document.getElementById("guideSafetyAlert"),
        suggestionCTA: document.getElementById("projectSuggestionCTA"), resultsArea: document.getElementById("projectResultsArea")
    }
};

let state = {
    selectedFile: null,
    materialCounts: {},
    materialLabels: {},
    manualInputNeeded: {},
    allProjects: [],
    selectedProject: null,
    ranked: [],
    isSuggestionShown: false
};

// =============================
// 2. CÁC HÀM TIỆN ÍCH HỆ THỐNG
// =============================

function normalizeKey(name) {
    return normalizeMaterialKey(name);
}

function switchScreen(screenName) {
    Object.values(dom.screens).forEach(el => el && el.classList.add("hidden"));
    if (dom.screens[screenName]) {
        dom.screens[screenName].classList.remove("hidden");
        dom.screens[screenName].classList.add("fade-in");
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const steps = ['upload', 'dashboard', 'guide'];
    steps.forEach(key => {
        const el = dom.steps[key]; if (!el) return;
        if (key === screenName) { el.classList.remove("opacity-50", "grayscale"); el.classList.add("step-active"); }
        else if (steps.indexOf(key) < steps.indexOf(screenName)) { el.classList.remove("opacity-50", "grayscale", "step-active"); }
        else { el.classList.remove("step-active"); el.classList.add("opacity-50", "grayscale"); }
    });
}

function setStatus(type, text) {
    if (dom.display.statusDot) {
        let colorClass = 'bg-slate-400'; // default
        if (type === 'loading') colorClass = 'bg-yellow-400 animate-pulse';
        else if (type === 'success') colorClass = 'bg-emerald-500';
        else if (type === 'ready') colorClass = 'bg-emerald-500'; // Green when image selected
        else if (type === 'error') colorClass = 'bg-red-500';

        dom.display.statusDot.className = `w-3 h-3 rounded-full shrink-0 ${colorClass}`;
        dom.display.statusText.textContent = text;
    }
}


// =============================
// 3. LOGIC XỬ LÝ VẬT LIỆU (CORE)
// =============================

function processDetectData(data) {
    state.materialCounts = {};
    state.materialLabels = {};
    state.manualInputNeeded = {};

    const items = data.items || [];
    const hazards = new Set(data.hazards || []);
    items.forEach(item => {
        const key = normalizeKey(item.name);
        if (Object.hasOwn(AI4G.HAZARDOUS_MATERIALS, key)) hazards.add(key);
        if (hazards.has(key) || !Object.hasOwn(MATERIAL_VI_MAP, key) || key === 'other') return;
        const label = MATERIAL_VI_MAP[key];
        const qty = item.quantity;
        const isManual = item.manual_input_required;

        state.materialLabels[key] = label;
        state.manualInputNeeded[key] = isManual;
        state.materialCounts[key] = (state.materialCounts[key] || 0) + (isManual ? 0 : Math.max(0, Number(qty) || 0));
    });
    const notice = document.getElementById("scanHazards");
    const names = Array.from(hazards, key => AI4G.HAZARDOUS_MATERIALS[key]).filter(Boolean);
    notice.hidden = names.length === 0;
    notice.textContent = names.length
        ? `Có thể có ${names.join(", ")} trong ảnh. Hãy nhờ người lớn xử lý và không dùng các vật này để thực hành.`
        : "";
    const preview = document.getElementById("scanPreview");
    const image = safeUrl(data.image);
    if (image) preview.src = image;
    else preview.removeAttribute("src");
    preview.hidden = !image;
}

// Hàm cập nhật số lượng và tự động render lại
window.updateQuantity = function (key, change) {
    let currentQty = state.materialCounts[key] || 0;
    let newQty = currentQty + change;

    if (newQty < 0) newQty = 0;

    state.materialCounts[key] = newQty;
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

// Nhập trực tiếp vào ô input
window.handleInputQty = function (key, value) {
    let val = parseInt(value) || 0;
    if (val < 0) val = 0;
    state.materialCounts[key] = val;
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

// Xác nhận Đúng/Sai cho AI
window.verifyMaterial = function (key, isCorrect) {
    if (isCorrect) {
        state.manualInputNeeded[key] = false;
        if ((state.materialCounts[key] || 0) <= 0) state.materialCounts[key] = 1;
    } else {
        delete state.materialCounts[key];
        delete state.manualInputNeeded[key];
        delete state.materialLabels[key];
    }
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

window.removeMaterial = function (key) {
    delete state.materialCounts[key];
    delete state.manualInputNeeded[key];
    renderMaterialTable();
    // Auto-update projects if already shown
    if (state.isSuggestionShown) renderProjectList();
}

function renderMaterialTable() {
    const tbody = dom.display.materialTable;
    const entries = Object.entries(state.materialCounts);

    if (entries.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="py-10 text-center text-slate-400 font-medium">Chưa có vật liệu nào được ghi nhận.</td></tr>`;
        return;
    }

    tbody.innerHTML = entries.map(([key, count]) => {
        const isManual = state.manualInputNeeded[key];
        const label = state.materialLabels[key] || key;
        const safeKey = esc(key);

        const qtyControl = `
        <div class="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
            <button type="button" data-mat-act="dec" data-key="${safeKey}" class="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all text-slate-600 font-bold">-</button>
            <input type="number" value="${Number(count) || 0}" min="0" data-mat-act="input" data-key="${safeKey}"
                   class="w-12 bg-transparent text-center font-bold text-slate-800 border-none focus:ring-0 text-sm" />
            <button type="button" data-mat-act="inc" data-key="${safeKey}" class="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all text-slate-600 font-bold">+</button>
        </div>
      `;

        const actionControl = isManual ? `
        <div class="flex flex-col gap-1.5 min-w-[70px]">
            <button type="button" data-mat-act="verify-yes" data-key="${safeKey}" class="bg-emerald-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-600 shadow-sm transition-all flex items-center justify-center gap-1 whitespace-nowrap">
                <i class="ri-check-line text-sm"></i> Đúng
            </button>
            <button type="button" data-mat-act="verify-no" data-key="${safeKey}" class="bg-red-50 text-red-500 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 transition-all flex items-center justify-center gap-1 whitespace-nowrap">
                <i class="ri-close-line text-sm"></i> Sai
            </button>
        </div>
      ` : `
        <button type="button" data-mat-act="remove" data-key="${safeKey}" class="w-10 h-10 flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
            <i class="ri-delete-bin-6-line text-lg"></i>
        </button>
      `;

        return `
        <tr class="${isManual ? 'bg-amber-50/30' : 'hover:bg-slate-50/50'} border-b border-slate-50 transition-all">
          <td class="py-4 px-3">
            <div class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <div class="w-3 h-3 rounded-full bg-emerald-500 flex-shrink-0"></div>
                <span class="font-bold text-slate-800 text-sm">${esc(label)}</span>
              </div>
              ${isManual ? '<div class="flex items-center gap-1 ml-5"><i class="ri-error-warning-line text-amber-500 text-xs"></i><span class="text-amber-600 text-xs font-bold uppercase tracking-wide">Cần bạn xác nhận</span></div>' : ''}
            </div>
          </td>
          <td class="py-4 px-3">
            <div class="flex items-center justify-end gap-3">
              ${qtyControl}
              ${actionControl}
            </div>
          </td>
        </tr>
      `;
    }).join("");
}

// =============================
// 4. FIREBASE & SUGGESTION ENGINE
// =============================

async function fetchAllProjectsFromFirebase() {
    try {
        dom.display.projectSummary.textContent = "Đang kết nối...";

        // Query from projects collection (public read for approved projects)
        const q = query(collection(db, "projects"), where("status", "==", "approved"),
            orderBy("created_at", "desc"), limit(100));
        const querySnapshot = await getDocs(q);
        const projects = [];

        querySnapshot.forEach((docSnap) => {
            const norm = normalizeProject(docSnap.id, docSnap.data());
            if (norm.status !== 'approved') return;
            const tag = catalog.get(norm.id);

            projects.push({
                id: norm.id,
                name: norm.title,
                field: norm.field,
                purpose: norm.summary,
                difficulty: norm.difficulty,
                timeMinutes: norm.time_minutes,
                time: norm.time_minutes + " phút",
                image: norm.image_url,
                // Nhãn trong catalog.js có số lượng đã kiểm tra; dự án mới chưa có nhãn thì dùng dữ liệu Firestore
                materials: tag ? tag.m : norm.material_quantities,
                tag,
                materials_list: norm.materials_display,
                iframe: norm.content_html,
                steps: norm.steps,
                author_name: norm.author_name
            });
        });

        state.allProjects = projects;
        setupFilters();
        dom.display.projectSummary.textContent = `${projects.length} dự án`;
        console.log(`Loaded ${projects.length} projects from projects collection`);
    } catch (e) {
        console.error("Firebase Sync Error:", e);
        dom.display.projectSummary.textContent = "Ngoại tuyến";
        toast.error("Lỗi", "Không thể tải dự án từ Firebase: " + e.message);
    }
}

// Initialize manual material selector (independent of projects)
function initManualMaterialSelector() {
    const sortedMaterials = AI4G.MATERIALS.map(({ key, label }) => [key, label]).sort((a, b) => a[1].localeCompare(b[1], "vi"));
    if (dom.inputs.manualSelect) {
        dom.inputs.manualSelect.innerHTML = `<option value="">-- Chọn vật liệu --</option>` + sortedMaterials.map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    }
}

function setupFilters() {
    ["filterDiff", "filterField", "filterPurpose", "filterGoal", "filterAge", "filterSafe"].forEach((k) => {
        const el = dom.inputs[k];
        if (el && !el.dataset.bound) {
            el.dataset.bound = "1";
            el.addEventListener('change', renderProjectList);
        }
    });
}

function currentFilters() {
    const v = (k) => (dom.inputs[k] ? dom.inputs[k].value : "");
    return {
        difficulty: v("filterDiff"), steam: v("filterField"), goal: v("filterGoal"), age: v("filterAge"), time: v("filterPurpose"),
        selfSafe: !!dom.inputs.filterSafe?.checked,
    };
}

function projectCard(p) {
    const tag = p.tag || {};
    const status = p.enough
        ? `<span class="rec-badge rec-badge--ok"><i class="ri-check-line" aria-hidden="true"></i> Đủ đồ</span>`
        : `<span class="rec-badge rec-badge--miss">Thiếu ${p.missing.length}</span>`;
    const steam = (tag.steam || "").split("").map((c) => `<span class="rec-tag rec-tag--${c}" title="${esc(catalog.STEAM[c])}">${c}</span>`).join("");
    const risks = (tag.risk || []).map((r) => `<i class="${catalog.RISKS[r].icon}" title="${esc(catalog.RISKS[r].text)}"></i>`).join("");
    const missing = p.missing.map((m) => `${m.need} ${esc(MATERIAL_VI_MAP[m.key] || m.key)}`).join(", ");
    return `
      <div class="project-card rec-card group bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden cursor-pointer flex flex-col hover:shadow-2xl hover:border-emerald-100 transition-all duration-300" data-id="${esc(p.id)}" role="button" tabindex="0">
          <div class="relative h-44 overflow-hidden shrink-0">
              <img src="${esc(safeUrl(p.image) || 'https://placehold.co/600x400')}" alt="" loading="lazy" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700">
              <div class="rec-badges">${status}</div>
          </div>
          <div class="p-5 flex flex-col flex-grow gap-2">
              <h4 class="font-bold text-slate-800 text-lg line-clamp-1">${esc(p.name)}</h4>
              <div class="rec-meta">${steam}<span>${esc(catalog.GOALS[tag.goal] || p.field || "")}</span><span><i class="ri-time-line" aria-hidden="true"></i> ${esc(p.timeMinutes)}′</span>${risks ? `<span class="rec-risk" title="Cần người lớn">${risks}</span>` : ""}</div>
              ${missing ? `<p class="text-xs text-amber-600 font-bold line-clamp-1">Cần thêm: ${missing}</p>` : ""}
              <div class="mt-auto pt-2">
                <div class="flex justify-between text-xs font-black text-slate-400 mb-1"><span>Hợp với em</span><span>${p.fit}%</span></div>
                <div class="w-full bg-slate-50 rounded-full h-2.5"><div class="bg-primary-gradient h-full rounded-full" style="width:${p.fit}%"></div></div>
              </div>
          </div>
      </div>`;
}

function renderProjectList() {
    if (!state.isSuggestionShown) return;
    const container = dom.display.projectList;
    const userHasItems = Object.keys(state.materialCounts).some(k => state.materialCounts[k] > 0);

    if (!userHasItems) {
        container.innerHTML = `<div class="col-span-full text-center py-16 text-slate-400">Hãy thêm vật liệu để xem gợi ý.</div>`;
        dom.display.projectSummary.textContent = "0 dự án";
        return;
    }

    const projects = recommend.rank(state.allProjects, state.materialCounts, { filters: currentFilters() }, taste);
    state.ranked = projects;

    if (projects.length === 0) {
        container.innerHTML = `<div class="col-span-full text-center py-16 text-slate-400">Chưa có dự án hợp. Thử bỏ bớt bộ lọc nhé!</div>`;
        dom.display.projectSummary.textContent = "0 dự án";
        return;
    }

    container.innerHTML = projects.map(projectCard).join("");
    dom.display.projectSummary.textContent = `${projects.length} dự án`;
}

async function openProject(id) {
    const i = state.ranked.findIndex((p) => String(p.id) === String(id));
    const p = state.ranked[i];
    if (!p) return showGuide(id);
    if (taste) taste.open(p, state.ranked.slice(0, i)); // dự án xếp trên mà em bỏ qua
    showGuide(id);
}

// =============================
// 6. HƯỚNG DẪN CHI TIẾT
// =============================

// Luôn là bước đầu tiên: làm sạch đúng loại vật liệu của dự án
function cleanCard(project) {
    const keys = Object.keys(project.materials || {});
    const lines = keys.map((k) => catalog.CLEAN[k]).filter(Boolean);
    return `
        <div class="rec-clean" role="note">
            <i class="ri-drop-line" aria-hidden="true"></i>
            <div><h5>Bước 0 · Làm sạch vật liệu</h5>
            <ul>${(lines.length ? lines : ["Rửa sạch, lau khô vật liệu trước khi làm."]).map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
        </div>${catalog.get(project.id) ? `
        <a class="rec-3d" href="../huong-dan-3d/du-an.html?id=${encodeURIComponent(project.id)}">
            <i class="ri-box-3-fill" aria-hidden="true"></i><span><b>Xem hướng dẫn 3D</b>Xoay, phóng to từng bước</span><i class="ri-arrow-right-line" aria-hidden="true"></i>
        </a>` : ""}
        <div class="rec-tools">
            <button type="button" class="rec-tool" data-save="${esc(String(project.id))}" aria-pressed="${window.AI4G.isSaved(String(project.id))}"><i class="ri-heart-3-line" aria-hidden="true"></i><span>Lưu</span></button>
            ${catalog.get(project.id) ? `<a class="rec-tool" href="../huong-dan-3d/the-on-tap.html?id=${encodeURIComponent(project.id)}"><i class="ri-stack-line" aria-hidden="true"></i><span>Flashcard ôn tập</span></a>` : ""}
        </div>`;
}

function showGuide(projectId) {
    const project = state.allProjects.find(p => String(p.id) === String(projectId));
    if (!project) return;

    state.selectedProject = project;
    dom.display.guideTitle.textContent = project.name;
    if (dom.display.guideTime) dom.display.guideTime.textContent = project.time;
    if (dom.display.guideDiff) dom.display.guideDiff.textContent = project.difficulty;

    const mediaContainer = dom.display.guideMedia;
    mediaContainer.innerHTML = "";
    const tag = project.tag || {};

    if (project.iframe && project.iframe.trim() !== "") {
        mediaContainer.innerHTML = `<div class="p-4 bg-white rounded-3xl">${cleanCard(project)}<div class="aspect-video">${safeEmbed(project.iframe) || `<div class="p-8 text-center text-slate-400">Video không được hỗ trợ.</div>`}</div></div>`;
    } else if (project.steps && project.steps.length > 0) {
        const stepsHtml = project.steps.map(step => {
            const stepImg = safeUrl(step.image);
            return `
            <div class="flex flex-col md:flex-row gap-8 mb-10 border-b border-slate-50 pb-8 last:border-0">
                ${stepImg ? `<div class="w-full md:w-5/12 shrink-0"><img src="${esc(stepImg)}" class="w-full h-56 object-cover rounded-3xl border border-slate-100 shadow-md"></div>` : ''}
                <div class="w-full ${stepImg ? 'md:w-7/12' : ''}"><h5 class="font-black text-emerald-600 mb-3 text-xl tracking-tight">BƯỚC ${esc(step.order)}</h5><p class="text-slate-700 leading-loose text-base">${esc(step.text || step.description)}</p></div>
            </div>`;
        }).join("");
        mediaContainer.innerHTML = `<div class="p-8 bg-white rounded-3xl h-full overflow-y-auto custom-scrollbar">${cleanCard(project)}${stepsHtml}</div>`;
    } else {
        mediaContainer.innerHTML = cleanCard(project) + `<div class="flex flex-col items-center justify-center h-full bg-slate-50 text-slate-300 aspect-video rounded-3xl border-2 border-dashed border-slate-100">
            <i class="ri-article-line text-5xl mb-3"></i><span class="font-bold">Đang soạn nội dung hướng dẫn...</span>
        </div>`;
    }

    const tools = (tag.tools || []).map((t) => catalog.TOOLS[t]);
    const matListHtml = [...(project.materials_list || []).map((m) => [m, "ri-recycle-line text-emerald-500"]), ...tools.map((t) => [t, "ri-tools-line text-slate-400"])]
        .map(([m, icon]) => `<li class="flex items-center gap-3 py-2 border-b border-slate-50 last:border-0 font-bold text-slate-600"><i class="${icon} text-xl" aria-hidden="true"></i> ${esc(m)}</li>`).join("");
    dom.display.guideMaterials.innerHTML = matListHtml || "<li>Đang lấy dữ liệu...</li>";

    // Mối nguy: theo nhãn; dự án chưa có nhãn thì dò chữ trong danh sách vật liệu
    const risks = tag.risk ? tag.risk.map((r) => catalog.RISKS[r])
        : (project.materials_list || []).filter(m => BUY_NEW_ITEMS.some(d => String(m).toLowerCase().includes(d))).map((m) => ({ icon: "ri-error-warning-line", text: m, tip: "Nhờ người lớn giúp." }));
    dom.display.guideSafety.innerHTML = risks.length ? `
        <div class="rec-safety" role="note">
            <h4><i class="ri-shield-flash-fill" aria-hidden="true"></i> Cần người lớn</h4>
            <ul>${risks.map((r) => `<li><i class="${r.icon}" aria-hidden="true"></i><span><b>${esc(r.text)}</b> ${esc(r.tip)}</span></li>`).join("")}</ul>
        </div>` : "";

    if (dom.buttons.finishProject) dom.buttons.finishProject.disabled = false;
    switchScreen('guide');
}

// =============================
// 7. SỰ KIỆT KHỞI CHẠY (EVENTS)
// =============================

document.addEventListener("DOMContentLoaded", async () => {
    // Event delegation cho bảng vật liệu (tránh inline onclick XSS)
    dom.display.materialTable.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-mat-act]");
        if (!btn) return;
        const key = btn.dataset.key;
        const act = btn.dataset.matAct;
        if (act === "dec") window.updateQuantity(key, -1);
        else if (act === "inc") window.updateQuantity(key, 1);
        else if (act === "verify-yes") window.verifyMaterial(key, true);
        else if (act === "verify-no") window.verifyMaterial(key, false);
        else if (act === "remove") window.removeMaterial(key);
    });
    dom.display.materialTable.addEventListener("input", (e) => {
        const input = e.target.closest("input[data-mat-act='input']");
        if (input) window.handleInputQty(input.dataset.key, input.value);
    });

    // Initialize manual material selector immediately (doesn't depend on Firebase)
    initManualMaterialSelector();

    // Fetch projects directly from public collection (no auth needed)
    fetchAllProjectsFromFirebase();

    // Get dropZone element
    const dropZone = document.getElementById('dropZone');

    // Drag & Drop Handlers
    if (dropZone) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.add('border-emerald-500', 'bg-emerald-50');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.remove('border-emerald-500', 'bg-emerald-50');
            }, false);
        });

        dropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                handleFileSelect(files[0]);
            }
        }, false);

        // Click to select
        dropZone.addEventListener('click', () => {
            dom.inputs.file.click();
        });
    }

    // File input change handler
    function handleFileSelect(file) {
        if (file && /^image\/(jpeg|png|webp|gif)$/i.test(file.type) && file.size <= 10 * 1024 * 1024) {
            state.selectedFile = file;
            dom.buttons.detect.disabled = false;
            setStatus("ready", `Đã chọn: ${file.name}`);
        } else {
            state.selectedFile = null;
            dom.buttons.detect.disabled = true;
            setStatus("error", "Chưa chọn ảnh hợp lệ");
            toast.error("Ảnh chưa hợp lệ", "Chọn ảnh JPEG, PNG, WebP hoặc GIF tối đa 10 MB.");
        }
    }

    // Pick & File Change
    dom.buttons.pickImage.addEventListener("click", () => dom.inputs.file.click());
    dom.inputs.file.addEventListener("change", (e) => {
        if (e.target.files[0]) {
            handleFileSelect(e.target.files[0]);
        }
    });

    // Nút Detect AI
    dom.buttons.detect.addEventListener("click", async () => {
        if (!state.selectedFile) return;
        const btn = dom.buttons.detect;
        btn.disabled = true;
        btn.innerHTML = `<i class="ri-loader-4-line animate-spin mr-2"></i> Đang nhận diện...`;

        try {
            const file = state.selectedFile;
            const photo = await AI4G.encodePhoto(file, { maxChars: 2_000_000, maxSide: 1280 });
            const payload = await (await fetch(photo)).blob();
            const data = await api.predict(payload, currentUser);
            if (file !== state.selectedFile) return;
            if (data.scans_left != null) toast.info(`Còn ${data.scans_left} lượt quét miễn phí hôm nay`);

            processDetectData(data);
            renderMaterialTable();
            setStatus("success", "Nhận diện hoàn tất!");
            switchScreen('dashboard');
            if (!Object.keys(state.materialCounts).length) {
                toast.info("Chưa nhận diện được vật liệu phù hợp", "Hãy thử ảnh rõ hơn hoặc dùng mục Thêm thủ công.");
            }
        } catch (e) {
            console.error("Detection Error:", e);
            if (!(await window.AI4G.askLogin(e, "Hết lượt quét hôm nay")))
                toast.error("Lỗi kết nối", `Không thể kết nối Server AI: ${e.message}`);
        } finally {
            btn.disabled = !state.selectedFile;
            btn.innerHTML = "Phân tích ngay";
        }
    });

    // Gợi ý sản phẩm
    dom.buttons.showSuggestions.addEventListener("click", () => {
        state.isSuggestionShown = true;
        dom.display.suggestionCTA.classList.add("hidden");
        dom.display.resultsArea.classList.remove("hidden");
        renderProjectList();
        dom.display.resultsArea.scrollIntoView({ behavior: 'smooth' });
    });

    // Click project
    dom.display.projectList.addEventListener('click', (e) => {
        const card = e.target.closest('.project-card');
        if (card) openProject(card.getAttribute('data-id'));
    });
    dom.display.projectList.addEventListener('keydown', (e) => {
        const card = e.target.closest('.project-card');
        if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openProject(card.getAttribute('data-id')); }
    });

    // Add thủ công
    dom.buttons.manualAdd.addEventListener("click", () => {
        const k = dom.inputs.manualSelect.value, q = Number(dom.inputs.manualQty.value);
        if (!Number.isInteger(q) || q < 1 || q > 999) {
            return toast.warning("Số lượng chưa hợp lệ", "Nhập số nguyên từ 1 đến 999.");
        }
        if (k) {
            state.materialCounts[k] = (state.materialCounts[k] || 0) + q;
            state.materialLabels[k] = MATERIAL_VI_MAP[k];
            state.manualInputNeeded[k] = false;
            renderMaterialTable();
            // Auto-update projects if already shown
            if (state.isSuggestionShown) renderProjectList();
        }
    });

    // [QUAN TRỌNG] NÚT HOÀN THÀNH -> HIỂN THỊ DIALOG VÀ CHUYỂN ĐẾN CỘNG ĐỒNG
    dom.buttons.finishProject.addEventListener("click", async () => {
        const projectName = state.selectedProject?.name || "dự án";
        if (taste && state.selectedProject) taste.done(state.selectedProject);

        // Cộng XP + Green Coin (mỗi dự án chỉ thưởng 1 lần, backend kiểm tra)
        if (currentUser && state.selectedProject?.id) {
            try {
                const result = await api.completeProject(currentUser, state.selectedProject.id);
                if (result.granted) showReward(result);
            } catch (e) {
                console.warn("Không cộng được coin:", e.message);
            }
        } else if (!currentUser) {
            toast.info("Mẹo nhỏ", "Đăng nhập để nhận Green Coin mỗi khi tái chế xong!", 3000);
        }

        // Show completion message with sharing option
        const shouldShare = await AI4G.confirm({ title: "Chúc mừng bạn! 🎉", message: `Bạn đã hoàn thành "${projectName}". Chia sẻ thành quả với cộng đồng nhé?`, confirmText: "Chia sẻ ngay", cancelText: "Để sau", icon: "cheer" });

        if (shouldShare) {
            // Save completion data to sessionStorage
            sessionStorage.setItem('completedProject', JSON.stringify({
                projectName: projectName,
                completedAt: new Date().toISOString()
            }));

            // Show success message
            toast.success("Hoàn thành!", "Đang chuyển đến trang cộng đồng để chia sẻ...", 2000);

            // Redirect to community quick post
            setTimeout(() => {
                window.location.href = CONFIG.COMMUNITY_URL + "?action=share";
            }, 2000);
        } else {
            // Just show success and option to do another project
            const doAnother = await AI4G.confirm({ title: "Tuyệt vời!", message: "Bạn có muốn làm thêm một dự án khác không?", confirmText: "Làm dự án khác", cancelText: "Không, cảm ơn", icon: "wave" });

            if (doAnother) {
                switchScreen('dashboard');
            }
        }
    });



    dom.buttons.backUpload.addEventListener("click", () => switchScreen('upload'));
    dom.buttons.backDashboard.addEventListener("click", () => switchScreen('dashboard'));


    switchScreen('upload');
});
// ============================================================
// Nút "Thêm thủ công" (gọi từ onclick trong detect/index.html)
// ============================================================
window.toggleManualSection = function () {
    const section = document.getElementById('manualAddSection');
    const icon = document.getElementById('toggleIcon');
    const isHidden = section.classList.toggle('hidden');
    icon.classList.toggle('rotate-45', !isHidden);
    icon.parentElement.classList.toggle('border-emerald-500', !isHidden);
    icon.parentElement.classList.toggle('text-emerald-600', !isHidden);
};

// Nút ♥ Lưu trong hướng dẫn (thư viện cá nhân)
document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-save]");
    if (!b) return;
    b.disabled = true;
    const now = await window.AI4G.toggleSaved(currentUser, b.dataset.save);
    if (now != null) b.setAttribute("aria-pressed", String(now));
    b.disabled = false;
});
