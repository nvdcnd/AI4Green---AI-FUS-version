// Trang Giáo án bắt buộc đăng nhập: chưa đăng nhập thì chuyển về login.html
const firebaseConfigGuard = window.AI4G.config.firebase;
if (!firebase.apps.length) firebase.initializeApp(firebaseConfigGuard);

firebase.auth().onAuthStateChanged((user) => {
    if (!user) {
        sessionStorage.setItem('redirectAfterLogin', window.location.href);
        window.location.href = "../login.html";
    }
});
