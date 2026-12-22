/**
 * Trang Cài đặt: tên, câu giới thiệu, ảnh đại diện (Greenie theo tính cách hoặc ảnh Google),
 * lớp học (vào lớp bằng mã, quản lý lớp của mình), xoá dữ liệu gợi ý, đăng xuất. Lưu qua POST /api/me/profile.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const AI4G = window.AI4G;
const auth = getAuth(initializeApp(AI4G.config.firebase));
const $ = (id) => document.getElementById(id);
let me = null;

function render(user) {
  const code = me.personality && me.personality.type;
  $("hello").textContent = `Chào ${me.displayName || user.displayName || "bạn"}!`;
  $("email").textContent = user.email || "";
  $("nameInput").value = me.displayName || user.displayName || "";
  $("taglineInput").value = me.tagline || "";
  $("googleImg").src = AI4G.safeUrl(user.photoURL || "") || "../assets/images/mascot/greenie.svg";
  $("mbtiImg").src = code ? `../assets/images/avatars/${code.toLowerCase()}.svg` : "../assets/images/mascot/greenie-think.svg";
  $("mbtiNote").textContent = code || "Làm trắc nghiệm trước";
  const mbti = document.querySelector('input[value="mbti"]');
  mbti.disabled = !code;
  document.querySelector(`input[value="${me.avatar === "mbti" && code ? "mbti" : "google"}"]`).checked = true;
  $("heroAvatar").src = AI4G.avatarUrl(me, user);
  $("heroAvatar").style.borderRadius = "50%";
  $("googleImg").nextElementSibling.textContent = user.photoURL ? "Ảnh Google" : "Ảnh mặc định"; // tài khoản email không có ảnh
}

async function loadClasses(user) {
  try {
    const r = await AI4G.api.classes(user);
    if (auth.currentUser?.uid !== user.uid) return;
    $("joined").innerHTML = r.joined.map((c) => `<span class="acc-chip"><i class="ri-team-line"></i> ${AI4G.escapeHtml(c.name)}${c.owner_name ? ` · ${AI4G.escapeHtml(c.owner_name)}` : ""}
      <button type="button" class="cls-x" data-leave="${AI4G.escapeHtml(c.id)}" aria-label="Rời lớp ${AI4G.escapeHtml(c.name)}"><i class="ri-logout-box-r-line"></i></button></span>`).join("")
      || `<p class="acc-muted">Chưa vào lớp nào.</p>`;
  } catch {
    if (auth.currentUser?.uid === user.uid) $("joined").textContent = "Chưa tải được danh sách lớp.";
  }
}

$("joined").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-leave]");
  const user = auth.currentUser;
  if (!button || !user) return;
  if (!(await AI4G.confirm({ title: "Rời lớp học?", message: "Em có thể tham gia lại bằng mã lớp.", confirmText: "Rời lớp" }))) return;
  button.disabled = true;
  try {
    await AI4G.api.leaveClass(user, button.dataset.leave);
    await loadClasses(user);
  } catch (err) {
    AI4G.toast.error("Chưa rời được lớp", err.message);
  } finally {
    button.disabled = false;
  }
});
$("joinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("joinCode").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) { $("joinCode").focus(); return AI4G.toast.warning("Mã lớp có 6 ký tự", "Ví dụ: K7M2QX"); }
  const btn = e.submitter; btn.disabled = true;
  try {
    const c = await AI4G.api.joinClass(auth.currentUser, code);
    $("joinCode").value = "";
    AI4G.toast.success("Đã vào lớp", c.name);
    loadClasses(auth.currentUser);
  } catch (err) { AI4G.toast.error("Chưa vào được lớp", err.message); }
  finally { btn.disabled = false; }
});

onAuthStateChanged(auth, async (user) => {
  $("gate").hidden = !!user;
  $("app").hidden = !user;
  if (!user) {
    $("loginLink").addEventListener("click", () => sessionStorage.setItem("redirectAfterLogin", location.href), { once: true });
    return;
  }
  me = await AI4G.loadMe(user);
  if (!me) return AI4G.toast.error("Không tải được hồ sơ", "Kiểm tra mạng rồi thử lại.");
  render(user);
  loadClasses(user);
});

// Đổi lựa chọn ảnh thì xem trước ngay
document.querySelectorAll('input[name="avatar"]').forEach((r) => r.addEventListener("change", () => {
  $("heroAvatar").src = AI4G.avatarUrl({ ...me, avatar: r.value }, auth.currentUser);
}));

$("profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const displayName = $("nameInput").value.trim();
  if (!displayName) { $("nameInput").focus(); return AI4G.toast.warning("Thiếu tên", "Hãy nhập tên hiển thị."); }
  $("saveBtn").disabled = true;
  try {
    const avatar = document.querySelector('input[name="avatar"]:checked').value;
    me = { ...me, ...(await AI4G.api.setProfile(auth.currentUser, { displayName, tagline: $("taglineInput").value.trim(), avatar })) };
    AI4G.me = me;
    render(auth.currentUser);
    AI4G.toast.success("Đã lưu");
  } catch (err) {
    AI4G.toast.error("Chưa lưu được", err.message);
  } finally {
    $("saveBtn").disabled = false;
  }
});

$("resetTaste").addEventListener("click", async () => {
  if (!(await AI4G.confirm({ title: "Học lại từ đầu?", message: "Greenie sẽ quên các loại dự án em hay chọn.", confirmText: "Đồng ý", cancelText: "Thôi" }))) return;
  localStorage.removeItem("ai4g_taste");
  AI4G.toast.success("Đã xoá", "Gợi ý sẽ học lại từ lần chọn tiếp theo.");
});

$("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
  location.href = "../index.html";
});
