/* ========================================
   ADMIN DASHBOARD - COMPLETE FUNCTIONALITY
   ======================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, collection, getDocs, getDoc, getCountFromServer, query, where, orderBy, limit,
    addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

// ============================================================
// FIREBASE & CORE CONFIGURATION
// ============================================================

const {
    config: { firebase: firebaseConfig, adminEmails: ADMIN_EMAILS },
    MATERIALS: STANDARD_MATERIALS,
    escapeHtml: esc,
    safeUrl,
    toMillis,
    normalizeProject
} = window.AI4G;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// ============================================================
// GLOBAL STATE
// ============================================================

let currentUser = null;
let currentSelectedMaterials = [];
let thumbnailFile = null;
let cachedUsers = new Map();
let cachedProjects = new Map();
let cachedPosts = new Map();

// ============================================================
// DOM HELPERS
// ============================================================

const $ = (id) => document.getElementById(id);

const GOOGLE_BTN_HTML = `
    <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
        <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
        <path fill="#FBBC05" d="M3.964 10.707c-.18-.54-.282-1.117-.282-1.707 0-.593.102-1.17.282-1.709V4.958H.957C.347 6.173 0 7.548 0 9c0 1.452.348 2.827.957 4.042l3.007-2.335z"/>
        <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
    </svg>
    Đăng nhập với Google
`;

// ============================================================
// AUTHENTICATION
// ============================================================

onAuthStateChanged(auth, (user) => {
    if (user?.emailVerified && ADMIN_EMAILS.includes(user.email)) {
        currentUser = user;
        showDashboard();
        loadDashboard();
    } else if (user) {
        currentUser = null;
        showToast('Bạn không có quyền truy cập admin!', 'error');
        setTimeout(() => {
            window.location.href = '../index.html';
        }, 1500);
    } else {
        currentUser = null;
        showLogin();
    }
});

$('googleSignInBtn').addEventListener('click', async () => {
    try {
        $('googleSignInBtn').disabled = true;
        $('googleSignInBtn').innerHTML = '<i class="ri-loader-4-line"></i> Đang đăng nhập...';

        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;

        if (!user.emailVerified || !ADMIN_EMAILS.includes(user.email)) {
            await signOut(auth);
            showToast('Email này không có quyền admin!', 'error');
            $('googleSignInBtn').disabled = false;
            $('googleSignInBtn').innerHTML = GOOGLE_BTN_HTML;
            return;
        }

        showToast('Đăng nhập thành công!', 'success');
    } catch (error) {
        console.error('Login error:', error);
        showToast('Lỗi đăng nhập: ' + error.message, 'error');
        $('googleSignInBtn').disabled = false;
        $('googleSignInBtn').innerHTML = GOOGLE_BTN_HTML;
    }
});

$('logoutBtn').addEventListener('click', async () => {
    try {
        await signOut(auth);
        showToast('Đã đăng xuất', 'success');
    } catch (error) {
        console.error('Logout error:', error);
        showToast('Lỗi đăng xuất', 'error');
    }
});

function showLogin() {
    $('loginScreen').classList.remove('hidden');
    $('adminDashboard').classList.add('hidden');
    const menuToggle = $('menuToggle');
    if (menuToggle) menuToggle.classList.add('hidden');
}

function showDashboard() {
    $('loginScreen').classList.add('hidden');
    $('adminDashboard').classList.remove('hidden');

    const menuToggle = $('menuToggle');
    if (menuToggle) {
        menuToggle.classList.remove('hidden');
    }

    if (currentUser) {
        $('adminName').textContent = currentUser.displayName || currentUser.email;
        $('adminEmail').textContent = currentUser.email;
    }
}

// ============================================================
// NAVIGATION & MOBILE SIDEBAR
// ============================================================

const navItems = document.querySelectorAll('.nav-item');
const sections = document.querySelectorAll('.content-section');
const adminSidebar = document.querySelector('.admin-sidebar');
const menuToggleBtn = $('menuToggle');

if (menuToggleBtn && adminSidebar) {
    menuToggleBtn.addEventListener('click', () => {
        adminSidebar.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 &&
            adminSidebar.classList.contains('open') &&
            !adminSidebar.contains(e.target) &&
            !menuToggleBtn.contains(e.target)) {
            adminSidebar.classList.remove('open');
        }
    });
}

navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const sectionId = item.dataset.section;

        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');

        sections.forEach(section => section.classList.remove('active'));
        $(`section-${sectionId}`).classList.add('active');

        if (adminSidebar) adminSidebar.classList.remove('open');

        const titles = {
            'overview': 'Tổng quan',
            'users': 'Quản lý người dùng',
            'projects': 'Quản lý dự án',
            'posts': 'Quản lý bài viết',
            'add-project': 'Thêm dự án hệ thống'
        };
        $('sectionTitle').textContent = titles[sectionId] || 'Tổng quan';

        if (sectionId === 'users') loadUsers();
        if (sectionId === 'projects') loadProjects();
        if (sectionId === 'posts') loadPosts();
    });
});

$('refreshBtn').addEventListener('click', () => {
    const activeSection = document.querySelector('.nav-item.active')?.dataset.section || 'overview';
    if (activeSection === 'overview') loadDashboard();
    if (activeSection === 'users') loadUsers();
    if (activeSection === 'projects') loadProjects();
    if (activeSection === 'posts') loadPosts();
    showToast('Đã làm mới dữ liệu', 'success');
});

// ============================================================
// DETAIL MODAL
// ============================================================

function openDetailModal(title, bodyHtml) {
    const modal = $('detailModal');
    if (!modal) return;
    $('detailModalTitle').textContent = title;
    $('detailModalBody').innerHTML = bodyHtml;
    modal.classList.remove('hidden');
    modal.style.display = 'grid';
}

function closeDetailModal() {
    const modal = $('detailModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
}

$('detailModal')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-detail]')) closeDetailModal();
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDetailModal();
});

// ============================================================
// DASHBOARD
// ============================================================

async function loadDashboard() {
    try {
        await Promise.all([loadStats(), loadRecentActivity()]);
    } catch (error) {
        console.error('Error loading dashboard:', error);
        showToast('Lỗi khi tải dữ liệu', 'error');
    }
}

async function loadStats() {
    try {
        const users = collection(db, 'users');
        const projects = collection(db, 'projects');
        const posts = collection(db, 'posts');
        const counts = await Promise.all([users, projects, posts, query(projects, where('status', '==', 'pending')),
            query(posts, where('status', '==', 'pending'))].map(async ref => (await getCountFromServer(ref)).data().count));
        $('totalUsers').textContent = counts[0];
        $('totalProjects').textContent = counts[1];
        $('totalPosts').textContent = counts[2];
        $('totalPending').textContent = counts[3] + counts[4];
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

async function loadRecentActivity() {
    const container = $('recentActivity');
    container.innerHTML = '<p style="color: #6b7280; text-align: center; padding: 2rem;">Đang tải...</p>';

    try {
        const [projectsSnapshot, postsSnapshot] = await Promise.all([
            getDocs(query(collection(db, 'projects'), orderBy('created_at', 'desc'), limit(10))),
            getDocs(query(collection(db, 'posts'), orderBy('created_at', 'desc'), limit(10)))
        ]);

        const activities = [];

        projectsSnapshot.forEach(d => {
            const p = normalizeProject(d.id, d.data());
            activities.push({
                type: 'project',
                text: `Dự án mới: ${p.title}`,
                timeMs: p.created_at_ms
            });
        });

        postsSnapshot.forEach(d => {
            const data = d.data();
            activities.push({
                type: 'post',
                text: `Bài viết mới: ${data.title || 'Bài chia sẻ'}`,
                timeMs: toMillis(data.created_at)
            });
        });

        activities.sort((a, b) => b.timeMs - a.timeMs);

        if (activities.length === 0) {
            container.innerHTML = '<p style="color: #6b7280; text-align: center; padding: 2rem;">Chưa có hoạt động nào</p>';
            return;
        }

        container.innerHTML = activities.slice(0, 10).map(activity => `
            <div class="activity-item">
                <div class="activity-icon">
                    <i class="${activity.type === 'project' ? 'ri-recycle-line' : 'ri-article-line'}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">${esc(activity.text)}</div>
                    <div class="activity-time">${esc(formatTime(activity.timeMs))}</div>
                </div>
            </div>
        `).join('');
    } catch (error) {
        console.error('Error loading activity:', error);
        container.innerHTML = '<p style="color: #ef4444; text-align: center; padding: 2rem;">Lỗi khi tải hoạt động</p>';
    }
}

// ============================================================
// USER MANAGEMENT
// ============================================================

async function loadUsers() {
    const tbody = $('usersTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const usersSnapshot = await getDocs(collection(db, 'users'));
        const users = [];
        cachedUsers.clear();

        usersSnapshot.forEach(d => {
            const u = { id: d.id, ...d.data() };
            users.push(u);
            cachedUsers.set(u.id, u);
        });

        users.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có người dùng nào</td></tr>';
            return;
        }

        tbody.innerHTML = users.map(user => {
            const completedCount = Array.isArray(user.completedProjects)
                ? user.completedProjects.length
                : (Number(user.projectCount) || 0);
            return `
            <tr>
                <td><strong>${esc(user.displayName || 'Chưa đặt tên')}</strong></td>
                <td>${esc(user.email || 'N/A')}</td>
                <td>${esc(formatDate(user.createdAt))}</td>
                <td>${completedCount}</td>
                <td>
                    <span class="status-badge active">
                        <i class="ri-checkbox-circle-fill"></i>
                        Hoạt động
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" data-act="view-user" data-id="${esc(user.id)}" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        <button class="btn-icon delete" data-act="delete-user" data-id="${esc(user.id)}" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
    } catch (error) {
        console.error('Error loading users:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

$('usersTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'view-user') window.viewUser(id);
    if (btn.dataset.act === 'delete-user') window.deleteUser(id);
});

window.viewUser = async (userId) => {
    let user = cachedUsers.get(userId);
    if (!user) {
        const snap = await getDoc(doc(db, 'users', userId));
        if (!snap.exists()) return showToast('Không tìm thấy người dùng', 'error');
        user = { id: snap.id, ...snap.data() };
    }
    const avatar = safeUrl(user.photoURL);
    const completed = Array.isArray(user.completedProjects) ? user.completedProjects.length : (user.projectCount || 0);
    openDetailModal('Hồ sơ người dùng', `
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
            ${avatar ? `<img src="${esc(avatar)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover">` : ''}
            <div>
                <div style="font-weight:800;font-size:1.15rem;color:#0f172a">${esc(user.displayName || 'Chưa đặt tên')}</div>
                <div style="color:#64748b">${esc(user.email || 'Chưa có email')}</div>
            </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#f8fafc;padding:12px;border-radius:12px">
            <div><b>XP:</b> ${Number(user.xp) || 0}</div>
            <div><b>Green Coin:</b> <i class="g-coin" aria-hidden="true"></i> ${Number(user.coins) || 0}</div>
            <div><b>Dự án hoàn thành:</b> ${completed}</div>
            <div><b>Ngày tham gia:</b> ${esc(formatDate(user.createdAt))}</div>
        </div>
        ${user.tagline ? `<p style="margin-top:12px"><b>Giới thiệu:</b> ${esc(user.tagline)}</p>` : ''}
    `);
};

window.deleteUser = async (userId) => {
    if (!(await AI4G.confirm({ title: "Xoá hồ sơ Firestore?", message: "Thao tác này xoá tài liệu hồ sơ và số dư XP, Green Coin trên tài liệu đó.", confirmText: "Xoá hồ sơ", danger: true }))) return;

    try {
        await deleteDoc(doc(db, 'users', userId));
        showToast('Đã xóa người dùng', 'success');
        loadUsers();
        loadStats();
    } catch (error) {
        console.error('Error deleting user:', error);
        showToast('Lỗi khi xóa người dùng', 'error');
    }
};

$('searchUsers').addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const rows = document.querySelectorAll('#usersTableBody tr');
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(searchTerm) ? '' : 'none';
    });
});

// ============================================================
// PROJECT MANAGEMENT
// ============================================================

async function loadProjects() {
    const tbody = $('projectsTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const projectsSnapshot = await getDocs(collection(db, 'projects'));
        const projects = [];
        cachedProjects.clear();

        projectsSnapshot.forEach(d => {
            const p = normalizeProject(d.id, d.data());
            projects.push(p);
            cachedProjects.set(p.id, p);
        });

        projects.sort((a, b) => b.created_at_ms - a.created_at_ms);

        if (projects.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có dự án nào</td></tr>';
            return;
        }

        tbody.innerHTML = projects.map(project => {
            const st = ['approved', 'pending', 'rejected'].includes(project.status) ? project.status : 'approved';
            const iconName = st === 'approved' ? 'checkbox-circle' : st === 'rejected' ? 'close-circle' : 'time';
            return `
            <tr data-status="${esc(st)}">
                <td><strong>${esc(project.title || 'Không có tiêu đề')}</strong></td>
                <td>${esc(project.author_name || 'Hệ thống')}</td>
                <td>
                    <span class="status-badge ${project.type === 'system' ? 'approved' : 'pending'}">
                        ${project.type === 'system' ? 'Hệ thống' : 'Cộng đồng'}
                    </span>
                </td>
                <td>${esc(formatDate(project.created_at_ms))}</td>
                <td>
                    <span class="status-badge ${st}">
                        <i class="ri-${iconName}-fill"></i>
                        ${esc(getStatusText(st))}
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" data-act="view-project" data-id="${esc(project.id)}" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        ${st !== 'approved' ? `
                            <button class="btn-icon approve" data-act="approve-project" data-id="${esc(project.id)}" title="Duyệt">
                                <i class="ri-check-line"></i>
                            </button>
                        ` : ''}
                        ${st !== 'rejected' ? `
                            <button class="btn-icon reject" data-act="reject-project" data-id="${esc(project.id)}" title="Từ chối">
                                <i class="ri-close-line"></i>
                            </button>
                        ` : ''}
                        <button class="btn-icon delete" data-act="delete-project" data-id="${esc(project.id)}" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
        applyModerationFilters('projects');
    } catch (error) {
        console.error('Error loading projects:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

$('projectsTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === 'view-project') window.viewProject(id);
    else if (act === 'approve-project') window.approveProject(id);
    else if (act === 'reject-project') window.rejectProject(id);
    else if (act === 'delete-project') window.deleteProject(id);
});

window.viewProject = async (projectId) => {
    let p = cachedProjects.get(projectId);
    if (!p) {
        const snap = await getDoc(doc(db, 'projects', projectId));
        if (!snap.exists()) return showToast('Không tìm thấy dự án', 'error');
        p = normalizeProject(snap.id, snap.data());
    }
    const img = safeUrl(p.image_url);
    const matsHtml = p.materials_display.length
        ? `<ul style="margin:6px 0 12px;padding-left:20px">${p.materials_display.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`
        : '<p>Chưa liệt kê vật liệu</p>';
    const stepsHtml = p.steps.length
        ? p.steps.map(s => `<div style="margin-bottom:8px;padding:8px 10px;background:#f8fafc;border-radius:10px"><b>Bước ${esc(s.order)}:</b> ${esc(s.text)}
            ${safeUrl(s.image) ? `<img src="${esc(safeUrl(s.image))}" alt="Ảnh bước ${esc(s.order)}" loading="lazy" style="display:block;max-width:100%;max-height:240px">` : ""}</div>`).join('')
        : '<p>Không có bước hướng dẫn</p>';

    openDetailModal(p.title, `
        ${img ? `<img src="${esc(img)}" alt="" style="width:100%;max-height:240px;object-fit:cover;border-radius:14px;margin-bottom:12px">` : ''}
        <p style="margin:0 0 10px">${esc(p.summary)}</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:0.88rem;color:#475569;margin-bottom:12px">
            <span><b>Tác giả:</b> ${esc(p.author_name)}</span>
            <span><b>Độ khó:</b> ${esc(p.difficulty)}</span>
            <span><b>Thời gian:</b> ${p.time_minutes} phút</span>
            <span><b>Lượt thích:</b> ${p.like_count}</span>
        </div>
        <b>Vật liệu:</b>
        ${matsHtml}
        <b>Các bước thực hiện:</b>
        <div style="margin-top:6px">${stepsHtml}</div>
    `);
};

window.approveProject = async (projectId) => {
    try {
        await updateDoc(doc(db, 'projects', projectId), {
            status: 'approved',
            approved_at: serverTimestamp(),
            approved_by: currentUser.uid
        });
        showToast('Đã duyệt dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error approving project:', error);
        showToast('Lỗi khi duyệt dự án', 'error');
    }
};

window.rejectProject = async (projectId) => {
    if (!(await AI4G.confirm({ title: "Từ chối dự án?", message: "Dự án này sẽ bị ẩn khỏi trang Cộng đồng và Tái chế.", confirmText: "Từ chối", danger: true }))) return;
    try {
        await updateDoc(doc(db, 'projects', projectId), {
            status: 'rejected',
            rejected_at: serverTimestamp(),
            rejected_by: currentUser.uid
        });
        showToast('Đã từ chối dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error rejecting project:', error);
        showToast('Lỗi khi từ chối dự án', 'error');
    }
};

window.deleteProject = async (projectId) => {
    if (!(await AI4G.confirm({ title: "Xác nhận xoá", message: "Bạn có chắc muốn xóa dự án này? Hành động này không thể hoàn tác.", confirmText: "Xoá", danger: true }))) return;

    try {
        await deleteDoc(doc(db, 'projects', projectId));
        showToast('Đã xóa dự án', 'success');
        loadProjects();
        loadStats();
    } catch (error) {
        console.error('Error deleting project:', error);
        showToast('Lỗi khi xóa dự án', 'error');
    }
};

function applyModerationFilters(kind) {
    const projects = kind === 'projects';
    const term = $(projects ? 'searchProjects' : 'searchPosts').value.trim().toLowerCase();
    const status = $(projects ? 'filterProjectStatus' : 'filterPostStatus').value;
    document.querySelectorAll(`#${kind}TableBody tr[data-status]`).forEach(row => {
        row.hidden = !(row.textContent.toLowerCase().includes(term)
            && (status === 'all' || row.dataset.status === status));
    });
}

$('searchProjects').addEventListener('input', () => applyModerationFilters('projects'));
$('filterProjectStatus').addEventListener('change', () => applyModerationFilters('projects'));

// ============================================================
// POST MANAGEMENT
// ============================================================

async function loadPosts() {
    const tbody = $('postsTableBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem;">Đang tải...</td></tr>';

    try {
        const postsSnapshot = await getDocs(collection(db, 'posts'));
        const posts = [];
        cachedPosts.clear();

        postsSnapshot.forEach(d => {
            const raw = d.data();
            const likeCount = Array.isArray(raw.likes) ? raw.likes.length : (Number(raw.likes) || 0);
            const post = {
                id: d.id,
                ...raw,
                like_count: likeCount,
                created_at_ms: toMillis(raw.created_at),
                status: raw.status || 'pending'
            };
            posts.push(post);
            cachedPosts.set(post.id, post);
        });

        posts.sort((a, b) => b.created_at_ms - a.created_at_ms);

        if (posts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #6b7280;">Chưa có bài viết nào</td></tr>';
            return;
        }

        tbody.innerHTML = posts.map(post => {
            const st = ['approved', 'pending', 'rejected'].includes(post.status) ? post.status : 'approved';
            const iconName = st === 'approved' ? 'checkbox-circle' : st === 'rejected' ? 'close-circle' : 'time';
            return `
            <tr data-status="${esc(st)}">
                <td><strong>${esc(post.title || 'Không có tiêu đề')}</strong></td>
                <td>${esc(post.author_name || 'Ẩn danh')}</td>
                <td>${esc(formatDate(post.created_at_ms))}</td>
                <td>${post.like_count}</td>
                <td>
                    <span class="status-badge ${st}">
                        <i class="ri-${iconName}-fill"></i>
                        ${esc(getStatusText(st))}
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon view" data-act="view-post" data-id="${esc(post.id)}" title="Xem">
                            <i class="ri-eye-line"></i>
                        </button>
                        ${st !== 'approved' ? `
                            <button class="btn-icon approve" data-act="approve-post" data-id="${esc(post.id)}" title="Duyệt">
                                <i class="ri-check-line"></i>
                            </button>
                        ` : ''}
                        ${st !== 'rejected' ? `
                            <button class="btn-icon reject" data-act="reject-post" data-id="${esc(post.id)}" title="Từ chối">
                                <i class="ri-close-line"></i>
                            </button>
                        ` : ''}
                        <button class="btn-icon delete" data-act="delete-post" data-id="${esc(post.id)}" title="Xóa">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
        applyModerationFilters('posts');
    } catch (error) {
        console.error('Error loading posts:', error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #ef4444;">Lỗi khi tải dữ liệu</td></tr>';
    }
}

$('postsTableBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === 'view-post') window.viewPost(id);
    else if (act === 'approve-post') window.approvePost(id);
    else if (act === 'reject-post') window.rejectPost(id);
    else if (act === 'delete-post') window.deletePost(id);
});

window.viewPost = async (postId) => {
    let post = cachedPosts.get(postId);
    if (!post) {
        const snap = await getDoc(doc(db, 'posts', postId));
        if (!snap.exists()) return showToast('Không tìm thấy bài viết', 'error');
        post = { id: snap.id, ...snap.data() };
    }
    const img = safeUrl(post.image_url);
    const likeCount = Array.isArray(post.likes) ? post.likes.length : (Number(post.likes) || 0);
    const tags = Array.isArray(post.tags) && post.tags.length
        ? `<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">${post.tags.map(t => `<span style="background:#ecfdf5;color:#059669;padding:3px 10px;border-radius:999px;font-size:0.8rem;font-weight:700">#${esc(t)}</span>`).join('')}</div>`
        : '';

    openDetailModal(post.title || 'Bài viết cộng đồng', `
        ${img ? `<img src="${esc(img)}" alt="" style="width:100%;max-height:280px;object-fit:cover;border-radius:14px;margin-bottom:12px">` : ''}
        <p style="margin:0 0 10px">${esc(post.summary || post.title || '')}</p>
        <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:0.88rem;color:#475569">
            <span><b>Tác giả:</b> ${esc(post.author_name || 'Ẩn danh')}</span>
            <span><b>Ngày đăng:</b> ${esc(formatDate(toMillis(post.created_at)))}</span>
            <span><b>Lượt thích:</b> ${likeCount}</span>
        </div>
        ${tags}
    `);
};

window.approvePost = async (postId) => {
    try {
        await updateDoc(doc(db, 'posts', postId), {
            status: 'approved',
            approved_at: serverTimestamp(),
            approved_by: currentUser.uid
        });
        showToast('Đã duyệt bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error approving post:', error);
        showToast('Lỗi khi duyệt bài viết', 'error');
    }
};

window.rejectPost = async (postId) => {
    if (!(await AI4G.confirm({ title: "Từ chối bài viết?", message: "Bài viết này sẽ bị ẩn khỏi bảng tin Cộng đồng.", confirmText: "Từ chối", danger: true }))) return;
    try {
        await updateDoc(doc(db, 'posts', postId), {
            status: 'rejected',
            rejected_at: serverTimestamp(),
            rejected_by: currentUser.uid
        });
        showToast('Đã từ chối bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error rejecting post:', error);
        showToast('Lỗi khi từ chối bài viết', 'error');
    }
};

window.deletePost = async (postId) => {
    if (!(await AI4G.confirm({ title: "Xác nhận xoá", message: "Bạn có chắc muốn xóa bài viết này? Hành động này không thể hoàn tác.", confirmText: "Xoá", danger: true }))) return;

    try {
        await deleteDoc(doc(db, 'posts', postId));
        showToast('Đã xóa bài viết', 'success');
        loadPosts();
        loadStats();
    } catch (error) {
        console.error('Error deleting post:', error);
        showToast('Lỗi khi xóa bài viết', 'error');
    }
};

$('searchPosts').addEventListener('input', () => applyModerationFilters('posts'));
$('filterPostStatus').addEventListener('change', () => applyModerationFilters('posts'));

// ============================================================
// ADD SYSTEM PROJECT
// ============================================================

function initMaterialSelector() {
    const select = $('materialSelect');
    select.innerHTML = '';
    STANDARD_MATERIALS.forEach(mat => {
        const option = document.createElement('option');
        option.value = mat.key;
        option.textContent = mat.label;
        select.appendChild(option);
    });
}

$('btnAddMaterial').addEventListener('click', () => {
    const select = $('materialSelect');
    const key = select.value;
    const label = select.options[select.selectedIndex].text;
    const qty = Number($('materialQty').value);

    if (!Number.isInteger(qty) || qty < 1 || qty > 999) {
        showToast('Số lượng phải là số nguyên từ 1 đến 999.', 'error');
        return;
    }

    const existingIndex = currentSelectedMaterials.findIndex(m => m.key === key);
    if (existingIndex >= 0) {
        if (currentSelectedMaterials[existingIndex].qty + qty > 999) {
            showToast('Mỗi vật liệu tối đa 999 đơn vị.', 'error');
            return;
        }
        currentSelectedMaterials[existingIndex].qty += qty;
    } else {
        currentSelectedMaterials.push({ key, label, qty });
    }
    $('materialQty').value = 1;
    renderSelectedMaterials();
});

function renderSelectedMaterials() {
    const container = $('selectedMaterialsList');
    container.innerHTML = '';

    if (currentSelectedMaterials.length === 0) {
        container.innerHTML = '<p class="empty-note">Chưa có vật liệu nào</p>';
        return;
    }

    currentSelectedMaterials.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'material-item';
        div.innerHTML = `
            <div><strong>${esc(item.label)}</strong> <span style="color: #0ea5e9;">x${item.qty}</span></div>
            <button type="button" data-remove-mat="${index}"><i class="ri-delete-bin-line"></i></button>
        `;
        container.appendChild(div);
    });
}

$('selectedMaterialsList').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-remove-mat]');
    if (!btn) return;
    const idx = parseInt(btn.dataset.removeMat, 10);
    if (!isNaN(idx)) {
        currentSelectedMaterials.splice(idx, 1);
        renderSelectedMaterials();
    }
});

function initThumbnailUpload() {
    const dropZone = $('thumbnailDropZone');
    const fileInput = $('projectThumbnailFile');
    const preview = $('thumbnailPreview');
    const removeBtn = $('removeThumbnailBtn');

    dropZone.addEventListener('click', (e) => {
        if (e.target === removeBtn || removeBtn.contains(e.target)) return;
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleThumbnailFile(file);
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '#0ea5e9';
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.style.borderColor = '';
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.style.borderColor = '';
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleThumbnailFile(file);
        }
    });

    removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        thumbnailFile = null;
        preview.classList.add('hidden');
        removeBtn.classList.add('hidden');
        dropZone.querySelector('.upload-content').style.display = 'block';
        fileInput.value = '';
    });
}

function handleThumbnailFile(file) {
    if (!file.type.startsWith('image/')) {
        showToast('Vui lòng chọn file ảnh!', 'error');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.', 'error');
        return;
    }

    thumbnailFile = file;

    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = $('thumbnailPreview');
        const removeBtn = $('removeThumbnailBtn');
        const dropZone = $('thumbnailDropZone');

        preview.src = e.target.result;
        preview.classList.remove('hidden');
        removeBtn.classList.remove('hidden');
        dropZone.querySelector('.upload-content').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

// Unified paste event for thumbnail and step images
document.addEventListener('paste', (e) => {
    const activeSection = document.querySelector('.content-section.active');
    if (!activeSection || activeSection.id !== 'section-add-project') return;

    const items = e.clipboardData?.items || [];
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            const activeElement = document.activeElement;
            if (activeElement && activeElement.tagName === 'TEXTAREA') {
                const stepSection = activeElement.closest('.form-section.step-card');
                if (stepSection) {
                    handleStepFile(file, stepSection);
                    e.preventDefault();
                    return;
                }
            }
            handleThumbnailFile(file);
            e.preventDefault();
            break;
        }
    }
});

function renumberSteps() {
    const steps = $('projectStepsContainer').querySelectorAll('.form-section.step-card');
    steps.forEach((step, index) => {
        step.dataset.step = String(index + 1);
        step.querySelector('h3').textContent = `Bước ${index + 1}`;
    });
}

$('addStepBtn').addEventListener('click', () => {
    const container = $('projectStepsContainer');
    const stepIndex = container.querySelectorAll('.form-section.step-card').length + 1;
    const stepDiv = document.createElement('div');
    stepDiv.className = 'form-section step-card';
    stepDiv.style.position = 'relative';
    stepDiv.dataset.step = String(stepIndex);
    stepDiv._stepFile = null;
    stepDiv.innerHTML = `
        <h3>Bước ${stepIndex}</h3>
        <div class="form-group">
            <label>Ảnh minh họa (tùy chọn)</label>
            <div class="upload-zone step-upload">
                <div class="upload-content">
                    <i class="ri-image-add-line"></i>
                    <p>Kéo thả ảnh hoặc click</p>
                    <small>Hoặc Ctrl+V khi đang gõ mô tả bước này</small>
                </div>
                <img class="preview hidden step-preview" alt="">
                <button type="button" class="btn-remove hidden step-remove-img" aria-label="Xoá ảnh bước">
                    <i class="ri-close-circle-fill"></i>
                </button>
            </div>
            <input type="file" class="hidden step-file" accept="image/*">
        </div>
        <div class="form-group">
            <label>Mô tả *</label>
            <textarea class="step-desc" rows="3" placeholder="Mô tả chi tiết..."></textarea>
        </div>
        ${stepIndex > 1 ? `<button type="button" class="btn-remove step-delete-card" aria-label="Xoá bước này" style="position:absolute;top:1.5rem;right:1.5rem;"><i class="ri-close-circle-fill"></i></button>` : ''}
    `;
    container.appendChild(stepDiv);
    setupStepUpload(stepDiv);
});

function setupStepUpload(stepDiv) {
    const uploadZone = stepDiv.querySelector('.step-upload');
    const fileInput = stepDiv.querySelector('.step-file');
    const preview = stepDiv.querySelector('.step-preview');
    const removeImgBtn = stepDiv.querySelector('.step-remove-img');
    const deleteStepBtn = stepDiv.querySelector('.step-delete-card');

    uploadZone.addEventListener('click', (e) => {
        if (e.target === removeImgBtn || removeImgBtn.contains(e.target)) return;
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleStepFile(file, stepDiv);
    });

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.style.borderColor = '#0ea5e9';
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.style.borderColor = '';
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.style.borderColor = '';
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            handleStepFile(file, stepDiv);
        }
    });

    removeImgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        stepDiv._stepFile = null;
        preview.classList.add('hidden');
        removeImgBtn.classList.add('hidden');
        uploadZone.querySelector('.upload-content').style.display = 'block';
        fileInput.value = '';
    });

    if (deleteStepBtn) {
        deleteStepBtn.addEventListener('click', () => {
            stepDiv.remove();
            renumberSteps();
        });
    }
}

function handleStepFile(file, stepDiv) {
    if (!file.type.startsWith('image/')) {
        showToast('Vui lòng chọn file ảnh!', 'error');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        showToast('Ảnh quá lớn! Vui lòng chọn ảnh nhỏ hơn 5MB.', 'error');
        return;
    }

    stepDiv._stepFile = file;

    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = stepDiv.querySelector('.step-preview');
        const removeBtn = stepDiv.querySelector('.step-remove-img');
        const uploadZone = stepDiv.querySelector('.step-upload');

        preview.src = e.target.result;
        preview.classList.remove('hidden');
        removeBtn.classList.remove('hidden');
        uploadZone.querySelector('.upload-content').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

// Submit project (Unified Schema with Community & Detect)
$('submitProjectBtn').addEventListener('click', async () => {
    const name = $('projectName').value.trim();
    const description = $('projectDescription').value.trim();
    const difficulty = $('projectDifficulty').value;
    const time = Number($('projectTime').value);
    const field = $('projectField').value;
    const materialsOther = $('projectMaterialsOther').value.trim();

    if (!name || !description) {
        showToast('Vui lòng điền đầy đủ tên và mô tả dự án!', 'error');
        return;
    }
    if (!Number.isInteger(time) || time < 1 || time > 600 || name.length > 160 || description.length > 4000) {
        showToast('Kiểm tra độ dài tên, mô tả và thời gian dự án (1–600 phút).', 'error');
        return;
    }

    if (currentSelectedMaterials.length === 0) {
        showToast('Vui lòng thêm ít nhất 1 vật liệu tái chế chính!', 'error');
        return;
    }

    if (!thumbnailFile) {
        showToast('Vui lòng chọn ảnh bìa!', 'error');
        return;
    }

    const stepDivs = Array.from($('projectStepsContainer').querySelectorAll('.form-section.step-card'));
    if (stepDivs.length < 1 || stepDivs.length > 20) {
        showToast('Dự án cần từ 1 đến 20 bước.', 'error');
        return;
    }

    for (let i = 0; i < stepDivs.length; i++) {
        const desc = stepDivs[i].querySelector('textarea').value.trim();
        if (!desc || desc.length > 2000) {
            showToast(`Bước ${i + 1} cần mô tả từ 1 đến 2.000 ký tự.`, 'error');
            return;
        }
    }

    const btn = $('submitProjectBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang tải ảnh bìa...';

    try {
        const thumbnailUrl = await AI4G.encodePhoto(thumbnailFile);

        btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang tải ảnh các bước...';
        const steps = [];
        const imageCount = stepDivs.filter(step => step._stepFile).length;
        for (let i = 0; i < stepDivs.length; i++) {
            const desc = stepDivs[i].querySelector('textarea').value.trim();
            let imgUrl = '';
            if (stepDivs[i]._stepFile) {
                imgUrl = await AI4G.encodePhoto(stepDivs[i]._stepFile, {
                    maxChars: Math.floor(520_000 / imageCount)
                });
            }
            steps.push({
                order: i + 1,
                text: desc,
                description: desc,
                image: imgUrl
            });
        }

        const materialsKeys = [];
        const materialQuantities = {};
        const materialsDisplay = [];

        currentSelectedMaterials.forEach(m => {
            materialsKeys.push(m.key);
            materialQuantities[m.key] = m.qty;
            materialsDisplay.push(`${m.qty} ${m.label}`);
        });

        if (materialsOther) {
            materialsOther.split('\n').map(l => l.trim()).filter(Boolean).forEach(line => {
                materialsDisplay.push(line);
            });
        }

        btn.innerHTML = '<i class="ri-loader-4-line"></i> Đang lưu dự án...';
        await addDoc(collection(db, 'projects'), {
            title: name,
            summary: description,
            description: description,
            image_url: thumbnailUrl,
            difficulty: difficulty,
            time_minutes: time,
            field: field,
            materials: materialsKeys,
            material_quantities: materialQuantities,
            materials_display: materialsDisplay,
            steps: steps,
            type: 'system',
            status: 'approved',
            is_verified: true,
            author_id: currentUser?.uid || 'admin',
            author_name: 'AI 4 Green',
            author_avatar: currentUser?.photoURL || '',
            created_at: serverTimestamp(),
            likes: [],
            executions: 0
        });

        showToast('Đã đăng dự án hệ thống thành công!', 'success');

        // Reset form
        $('projectName').value = '';
        $('projectDescription').value = '';
        $('projectTime').value = 30;
        $('projectMaterialsOther').value = '';
        $('projectThumbnailFile').value = '';
        currentSelectedMaterials = [];
        renderSelectedMaterials();
        thumbnailFile = null;
        $('thumbnailPreview').classList.add('hidden');
        $('removeThumbnailBtn').classList.add('hidden');
        $('thumbnailDropZone').querySelector('.upload-content').style.display = 'block';
        $('projectStepsContainer').innerHTML = '';
        $('addStepBtn').click();

        loadStats();
    } catch (error) {
        console.error('Error submitting project:', error);
        showToast('Lỗi khi đăng dự án: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="ri-send-plane-fill"></i> Đăng dự án';
    }
});

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function formatDate(timestamp) {
    const ms = toMillis(timestamp);
    if (!ms) return 'N/A';
    return new Date(ms).toLocaleDateString('vi-VN');
}

function formatTime(timestamp) {
    const ms = toMillis(timestamp);
    if (!ms) return 'N/A';
    const diff = Math.floor((Date.now() - ms) / 1000);

    if (diff < 60) return 'Vừa xong';
    if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} ngày trước`;
    return new Date(ms).toLocaleDateString('vi-VN');
}

function getStatusText(status) {
    const statusMap = {
        'approved': 'Đã duyệt',
        'pending': 'Chờ duyệt',
        'rejected': 'Từ chối'
    };
    return statusMap[status] || 'Đã duyệt';
}

function showToast(message, type = 'info') {
    AI4G.toast({ type, message });
}

// ============================================================
// INITIALIZATION
// ============================================================

initMaterialSelector();
initThumbnailUpload();
$('addStepBtn').click();

console.log('🚀 Admin Dashboard loaded successfully');
