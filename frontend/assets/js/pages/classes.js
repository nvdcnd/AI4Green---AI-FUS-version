/**
 * Lớp học: tạo lớp → mã 6 ký tự cho học sinh nhập ở trang Cài đặt,
 * xem XP và số dự án đã hoàn thành của từng em, xoá em khỏi lớp, xoá lớp.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const AI4G = window.AI4G;
const esc = AI4G.escapeHtml;
const auth = getAuth(initializeApp(AI4G.config.firebase));
const $ = (id) => document.getElementById(id);
let classes = [];

function render() {
  $("classList").innerHTML = classes.length ? classes.map((c) => {
    const total = c.members.reduce((n, m) => n + m.projects, 0);
    return `<section class="acc-card cls" data-id="${esc(c.id)}">
      <div class="cls-head">
        <h2><i class="ri-team-line"></i> ${esc(c.name)}</h2>
        <button class="cls-code" type="button" data-copy="${esc(c.code)}" title="Bấm để chép mã">Mã lớp <b>${esc(c.code)}</b> <i class="ri-file-copy-line"></i></button>
      </div>
      <p class="acc-muted">${c.members.length} học sinh · ${total} dự án đã hoàn thành</p>
      ${c.members.length ? `<table class="cls-table"><thead><tr><th>Học sinh</th><th>XP</th><th>Dự án</th><th></th></tr></thead><tbody>
        ${c.members.map((m) => `<tr><td>${esc(m.name)}</td><td>${m.xp}</td><td>${m.projects}</td>
          <td><button class="cls-x" type="button" data-kick="${esc(m.uid)}" aria-label="Xoá ${esc(m.name)} khỏi lớp"><i class="ri-user-unfollow-line"></i></button></td></tr>`).join("")}
      </tbody></table>` : `<p class="cls-empty">Chưa có học sinh. Gửi mã <b>${esc(c.code)}</b> để các em vào lớp ở trang <b>Cài đặt</b>.</p>`}
      <button class="acc-btn acc-btn--danger cls-del" type="button" data-del>Xoá lớp</button>
    </section>`;
  }).join("") : `<p class="acc-muted">Chưa có lớp nào. Tạo lớp đầu tiên ở trên nhé!</p>`;
}

async function load() {
  const r = await AI4G.api.classes(auth.currentUser);
  $("app").hidden = false;
  classes = r.owned;
  render();
}

$("newClass").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("className").value.trim();
  if (!name) return $("className").focus();
  const btn = e.submitter; btn.disabled = true;
  try {
    classes.unshift(await AI4G.api.createClass(auth.currentUser, name));
    $("className").value = "";
    render();
    AI4G.toast.success("Đã tạo lớp", `Mã lớp: ${classes[0].code}`);
  } catch (err) {
    AI4G.toast.error("Chưa tạo được lớp", err.message);
  } finally { btn.disabled = false; }
});

$("classList").addEventListener("click", async (e) => {
  const card = e.target.closest(".cls");
  const copy = e.target.closest("[data-copy]"), kick = e.target.closest("[data-kick]"), del = e.target.closest("[data-del]");
  if (copy) {
    try {
      await navigator.clipboard.writeText(copy.dataset.copy);
      AI4G.toast.success("Đã chép mã lớp", copy.dataset.copy);
    } catch {
      AI4G.toast.warning("Chưa chép được mã lớp", `Bạn có thể nhập lại mã ${copy.dataset.copy}.`);
    }
    return;
  }
  if (!card || !(kick || del)) return;
  const c = classes.find((x) => x.id === card.dataset.id);
  const ok = await AI4G.confirm({ title: del ? `Xoá lớp ${c.name}?` : "Xoá học sinh khỏi lớp?", message: del ? "Học sinh sẽ rời lớp. Tiến độ của các em vẫn được giữ." : "Em ấy có thể vào lại bằng mã lớp.", confirmText: "Xoá", cancelText: "Thôi", icon: "point" });
  if (!ok) return;
  try {
    if (del) { await AI4G.api.deleteClass(auth.currentUser, c.id); classes = classes.filter((x) => x !== c); }
    else { await AI4G.api.removeMember(auth.currentUser, c.id, kick.dataset.kick); c.members = c.members.filter((m) => m.uid !== kick.dataset.kick); }
    render();
  } catch (err) { AI4G.toast.error("Chưa xoá được", err.message); }
});

onAuthStateChanged(auth, async (user) => {
  $("gate").hidden = !!user;
  if (!user) {
    $("app").hidden = true;
    $("loginLink").addEventListener("click", () => sessionStorage.setItem("redirectAfterLogin", location.href), { once: true });
    return;
  }
  await AI4G.loadMe(user);
  try { await load(); } catch (err) { AI4G.toast.error("Không tải được lớp học", err.message); }
});
