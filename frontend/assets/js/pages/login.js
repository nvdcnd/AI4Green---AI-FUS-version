/**
 * Trang đăng nhập: Google hoặc email + mật khẩu (đăng ký, quên mật khẩu)
 * → quay lại trang trước đó.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
    getAuth, GoogleAuthProvider, signInWithPopup,
    signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile,
    sendEmailVerification, signOut,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const AI4G = window.AI4G;
const app = initializeApp(AI4G.config.firebase);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

const btn = document.getElementById('googleLoginBtn');
const BTN_HTML = btn.innerHTML;

function goBack() {
    const redirectUrl = sessionStorage.getItem('redirectAfterLogin');
    sessionStorage.removeItem('redirectAfterLogin');
    location.href = AI4G.sameOriginPath(redirectUrl, AI4G.siteUrl('index.html'));
}

// Sau đăng nhập: tạo hồ sơ (nếu chưa có) rồi quay lại trang trước
async function afterSignIn(user) {
    await AI4G.loadMe(user);
    goBack();
}

async function verifyEmail(user) {
    auth.languageCode = 'vi';
    try {
        await sendEmailVerification(user);
        AI4G.toast.success('Hãy xác minh email', 'Em mở thư xác minh (kiểm tra cả mục Spam) rồi đăng nhập lại.');
    } finally {
        await signOut(auth);
    }
}

// ---------- Email + mật khẩu ----------
const $ = (id) => document.getElementById(id);
const form = $('authForm');
let mode = 'in';   // in | up | reset
const ERR = {
    'auth/invalid-email': 'Email chưa đúng.',
    'auth/missing-password': 'Em chưa nhập mật khẩu.',
    'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
    'auth/email-already-in-use': 'Email này đã có tài khoản. Em bấm "Đăng nhập" nhé!',
    'auth/invalid-credential': 'Sai email hoặc mật khẩu.',
    'auth/wrong-password': 'Sai email hoặc mật khẩu.',
    'auth/user-not-found': 'Sai email hoặc mật khẩu.',
    'auth/too-many-requests': 'Thử sai nhiều quá. Em đợi một lát rồi thử lại nhé.',
    'auth/network-request-failed': 'Mất mạng rồi. Em kiểm tra kết nối nhé.',
    'auth/operation-not-allowed': 'Đăng nhập bằng email chưa được bật. Em dùng Google nhé.',
};
const errText = (e) => ERR[e.code] || e.message || 'Có lỗi xảy ra. Em thử lại nhé.';

const SUBMIT = { in: 'Đăng nhập', up: 'Tạo tài khoản', reset: 'Gửi link đặt lại' };
function setMode(m) {
    mode = m;
    form.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(m); });
    document.querySelectorAll('.auth-tabs [data-mode]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.mode === m)));
    document.querySelector('.auth-tabs').hidden = m === 'reset';
    $('resetHint').hidden = m !== 'reset';
    $('submitBtn').textContent = SUBMIT[m];
    $('passInput').autocomplete = m === 'up' ? 'new-password' : 'current-password';
}
setMode('in');
document.querySelector('.auth-tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-mode]'); if (t) setMode(t.dataset.mode); });
$('forgotBtn').addEventListener('click', () => setMode('reset'));
$('backBtn').addEventListener('click', () => setMode('in'));
$('eyeBtn').addEventListener('click', () => {
    const show = $('passInput').type === 'password';
    $('passInput').type = show ? 'text' : 'password';
    $('eyeBtn').innerHTML = `<i class="ri-eye${show ? '-off' : ''}-line"></i>`;
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('emailInput').value.trim(), pass = $('passInput').value, name = $('nameInput').value.trim();
    if (!email) return $('emailInput').focus();
    if (mode === 'up' && !name) { $('nameInput').focus(); return AI4G.toast.warning('Thiếu tên', 'Em cho Greenie biết tên nhé.'); }
    if (mode !== 'reset' && pass.length < 6) { $('passInput').focus(); return AI4G.toast.warning('Mật khẩu ngắn quá', 'Cần ít nhất 6 ký tự.'); }
    const sub = $('submitBtn');
    sub.disabled = true;
    sub.innerHTML = '<i class="ri-loader-4-line ri-spin"></i>';
    try {
        if (mode === 'reset') {
            auth.languageCode = 'vi';
            await sendPasswordResetEmail(auth, email);
            AI4G.toast.success('Đã gửi!', 'Em mở hộp thư (cả mục Spam) và bấm link để đặt mật khẩu mới.');
            setMode('in');
        } else if (mode === 'up') {
            const { user } = await createUserWithEmailAndPassword(auth, email, pass);
            await updateProfile(user, { displayName: name });
            setMode('in');
            await verifyEmail(user);
        } else {
            const { user } = await signInWithEmailAndPassword(auth, email, pass);
            if (user.emailVerified) await afterSignIn(user);
            else await verifyEmail(user);
        }
    } catch (err) {
        console.error('Lỗi:', err);
        AI4G.toast.error('Chưa được rồi', errText(err));
    } finally {
        sub.disabled = false;
        sub.textContent = SUBMIT[mode];
    }
});

// ---------- Google ----------
btn.addEventListener('click', async () => {
    try {
        btn.style.opacity = '0.7';
        btn.innerHTML = `<span><i class="ri-loader-4-line ri-spin"></i> Đang kết nối...</span>`;
        const result = await signInWithPopup(auth, provider);
        await afterSignIn(result.user);
    } catch (error) {
        console.error("Lỗi:", error);
        alert(error.code === 'auth/popup-closed-by-user' ? "Bạn đã đóng cửa sổ đăng nhập." : (error.message || "Có lỗi xảy ra. Vui lòng thử lại."));
        btn.style.opacity = '1';
        btn.innerHTML = BTN_HTML;
    }
});
