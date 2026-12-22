/* =========================================
   AI4GREEN LESSON PLANNER - JAVASCRIPT
   3-Step Flow with Optional Features
   ========================================= */

// ========== FIREBASE CONFIGURATION ==========
// Cấu hình lấy từ assets/js/core/config.js
const firebaseConfig = window.AI4G.config.firebase;

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;

// ========== API CONFIGURATION ==========

// ========== STATE MANAGEMENT ==========
let currentStep = 1;

// Complete Project Object (replaces simple lessonData)
let currentProject = {
    // Firebase ID
    id: null,

    // Basic Info
    title: '',
    grade: 'THCS',
    duration: 45,
    subject: '',
    objectives: '',
    materials: '',

    // Workflow Status
    status: 'draft', // draft | lesson_created | worksheet_created | graded | completed
    currentStep: 1,

    // Generated Content
    lessonPlan: null, // { html, createdAt, editedAt }
    worksheet: null,  // { type, html, focus, createdAt }

    // Grading Results (multiple students)
    gradingResults: [], // [{ studentName, imageUrl, score, feedback, strengths, improvements, gradedAt }]

    // Teacher Notes
    teacherNotes: '',

    // Metadata
    authorId: null,
    authorName: null,
    createdAt: null,
    updatedAt: null,
    lastOpenedAt: null
};

// ========== DOM ELEMENTS ==========
const $ = (id) => document.getElementById(id);

// ========== AUTHENTICATION ==========
auth.onAuthStateChanged((user) => {
    window.AI4G.loadMe(user);
    if (user) {
        currentUser = user;

        if ($('userInfo')) {
            $('userInfo').style.display = 'flex';
            const fallbackAv = "../assets/images/mascot/greenie.svg";
            $('userAvatar').src = window.AI4G.safeUrl(user.photoURL) || fallbackAv;
            $('userName').innerText = user.displayName || user.email || 'Giáo viên';
        }

        if (typeof loadProjectLibrary === 'function') {
            loadProjectLibrary();
        }
    } else {
        currentUser = null;
        sessionStorage.setItem('redirectAfterLogin', window.location.href);
        window.location.href = "../login.html";
    }
});

// Prevent back button bypass - check auth when page becomes visible
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !currentUser) {
        console.log("Page visible but no user - redirecting to login");
        sessionStorage.setItem('redirectAfterLogin', window.location.href);
        window.location.href = "../login.html";
    }
});

if ($('logoutBtn')) {
    $('logoutBtn').addEventListener('click', () => {
        auth.signOut().then(() => {
            showToast('Đã đăng xuất');
        });
    });
}

// ========== STEP NAVIGATION (3 STEPS ONLY) ==========
function nextStep(step) {
    if (!validateStep(currentStep)) {
        return;
    }

    saveStepData(currentStep);
    currentStep = step;
    updateStepUI();
}

function prevStep(step) {
    currentStep = step;
    updateStepUI();
}

function updateStepUI() {
    document.querySelectorAll('.step-content').forEach(el => {
        el.classList.remove('active');
    });

    const stepEl = $(`step-${currentStep}`);
    if (stepEl) stepEl.classList.add('active');

    document.querySelectorAll('.step-item').forEach((el, index) => {
        el.classList.remove('active');
        if (currentStep > 3 || index + 1 < currentStep) {
            el.classList.add('completed');
        } else {
            el.classList.remove('completed');
        }
    });

    const activeSidebarStep = document.querySelector(`.step-item[data-step="${currentStep}"]`);
    if (activeSidebarStep) {
        activeSidebarStep.classList.add('active');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function validateStep(step) {
    switch (step) {
        case 1:
            if (!$('subject').value.trim()) {
                showToast('Vui lòng nhập môn học', 'error');
                $('subject').focus();
                return false;
            }
            const classNo = Number($('classNo').value);
            const [first, last] = { TieuHoc: [1, 5], THCS: [6, 9], THPT: [10, 12] }[$('grade').value];
            if ($('classNo').value && (!Number.isInteger(classNo) || classNo < first || classNo > last)) {
                showToast(`Khối lớp cần nằm trong khoảng ${first}–${last}.`, 'error');
                $('classNo').focus();
                return false;
            }
            return true;
        case 2:
            if (!$('materials').value.trim()) {
                showToast('Vui lòng nhập vật liệu hoặc tải ảnh lên', 'error');
                return false;
            }
            return true;
        default:
            return true;
    }
}

function saveStepData(step) {
    switch (step) {
        case 1:
            currentProject.title = $('projectName')?.value || `${$('subject').value} - ${$('grade').value}`;
            currentProject.grade = $('grade').value;
            currentProject.classNo = $('classNo').value;
            currentProject.duration = $('duration').value;
            currentProject.subject = $('subject').value;
            currentProject.objectives = $('objectives').value;
            break;
        case 2:
            currentProject.materials = $('materials').value;
            break;
    }
}

function resetWorkflow() {
    resetGradingPhoto();
    $('retrySaveGrades').hidden = true;
    currentStep = 1;

    // Reset currentProject
    currentProject = {
        id: null,
        title: '',
        grade: 'THCS',
        duration: 45,
        subject: '',
        objectives: '',
        materials: '',
        status: 'draft',
        currentStep: 1,
        lessonPlan: null,
        worksheet: null,
        gradingResults: [],
        teacherNotes: '',
        authorId: null,
        authorName: null,
        createdAt: null,
        updatedAt: null,
        lastOpenedAt: null
    };

    // Reset form inputs
    if ($('projectName')) $('projectName').value = '';
    $('grade').value = 'THCS';
    $('classNo').value = '';
    $('studentName').value = '';
    $('duration').value = 45;
    $('subject').value = '';
    $('objectives').value = '';
    $('materials').value = '';

    // Hide previews
    if ($('lessonPreview')) $('lessonPreview').style.display = 'none';
    if ($('extrasPanel')) $('extrasPanel').hidden = true;
    if ($('completionActions')) $('completionActions').style.display = 'none';
    if ($('worksheetPreview')) $('worksheetPreview').style.display = 'none';
    if ($('gradingResult')) $('gradingResult').style.display = 'none';

    updateStepUI();
    showToast('Đã reset workflow, bắt đầu bài mới!');
}

function showToast(message, type = 'success') {
    AI4G.toast({ type, message });
}

function setLoading(elementId, isLoading, loadingText = 'Đang xử lý...') {
    const el = $(elementId);
    if (!el) return;

    if (isLoading) {
        el.disabled = true;
        el.dataset.originalText = el.innerHTML;
        el.innerHTML = `<i class="ri-loader-4-line" style="animation: spin 1s linear infinite;"></i> ${loadingText}`;
    } else {
        el.disabled = false;
        if (el.dataset.originalText) {
            el.innerHTML = el.dataset.originalText;
        }
    }
}

const style = document.createElement('style');
style.textContent = `
    @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }
`;
document.head.appendChild(style);

// ========== YOLO DETECTION ==========
if ($('yoloBtn')) {
    $('yoloBtn').addEventListener('click', () => {
        $('hiddenYoloInput').click();
    });
}

if ($('hiddenYoloInput')) {
    $('hiddenYoloInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const status = $('statusStep2');
        setLoading('yoloBtn', true, 'Đang nhận diện...');
        status.textContent = 'AI đang phân tích ảnh...';

        try {
            const data = await window.AI4G.api.predict(file, currentUser);
            // Backend trả items: [{ name, label, quantity }]
            const text = (data.items || []).filter(it => !Object.hasOwn(AI4G.HAZARDOUS_MATERIALS, it.name)
                && it.name !== 'other').map(it => `${it.quantity} ${it.label || it.name}`).join(", ");
            if (!text) throw new Error("Không phát hiện vật liệu nào trong ảnh");
            $('materials').value = text;

            status.innerHTML = '<i class="ri-check-line" aria-hidden="true"></i> Đã nhận diện thành công!';
            showToast('Nhận diện vật liệu thành công!');
        } catch (err) {
            console.warn(err);
            status.textContent = err.message + '. Thầy cô có thể nhập vật liệu thủ công.';
            showToast('Chưa nhận diện được vật liệu', 'error');
        } finally {
            e.target.value = '';
            setLoading('yoloBtn', false);
        }
    });
}

// ========== LESSON GENERATION ==========
if ($('generateLessonBtn')) {
    $('generateLessonBtn').addEventListener('click', async () => {
        const status = $('statusStep3');
        setLoading('generateLessonBtn', true, 'AI đang soạn bài...');
        const project = currentProject;
        status.textContent = 'AI đang soạn giáo án...';

        try {
            const data = await window.AI4G.api.request('/api/ai/lesson', { method: 'POST', user: currentUser, body: lessonBody(), timeoutMs: 180000 });
            if (project !== currentProject) return;

            const cleanHtml = window.AI4G.sanitizeHtml(data.html);
            currentProject.title = data.title;
            currentProject.lessonPlan = {
                html: cleanHtml,
                createdAt: Date.now()
            };
            currentProject.status = 'lesson_created';
            currentProject.currentStep = 3;

            $('lessonTitle').textContent = data.title;
            $('lessonContent').innerHTML = cleanHtml;
            $('lessonPreview').style.display = 'block';
            $('extrasPanel').hidden = false;
            $('completionActions').style.display = 'block';

            if (currentUser && $('saveLessonBtn')) {
                $('saveLessonBtn').style.display = 'flex';
            }

            status.innerHTML = '<i class="ri-check-line" aria-hidden="true"></i> Đã soạn xong giáo án!';
            showToast('Tạo giáo án thành công!');

            // AUTO-SAVE to Firebase
            if (currentUser) {
                try {
                    await saveToFirebase();
                    console.log('✓ Auto-saved to library');
                } catch (saveError) {
                    showToast('Chưa lưu vào thư viện: ' + saveError.message, 'error');
                }
            }
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi tạo giáo án: ' + e.message, 'error');
        } finally {
            setLoading('generateLessonBtn', false);
        }
    });
}

// Thông tin bài dạy gửi backend. Khung đề mục 5512/2345 do backend dựng (backend/lesson_plan.py); AI chỉ điền nội dung
function lessonBody() {
    const v = (id, fallback) => ($(id)?.value || '').trim() || fallback || ''; // đọc form, không ghi đè currentProject.title
    const level = v('grade', currentProject.grade) || 'THCS';
    const minutes = parseInt(v('duration', currentProject.duration), 10) || 45;
    const perPeriod = level === 'TieuHoc' ? 35 : 45;
    return {
        level,
        subject: v('subject', currentProject.subject) || 'Khoa học',
        grade: v('classNo'),
        topic: v('projectName'),
        periods: Math.min(6, Math.max(1, Math.round(minutes / perPeriod))),
        minutes,
        materials: v('materials', currentProject.materials),
        objectives: v('objectives', currentProject.objectives),
        teacher: currentUser?.displayName || '',
    };
}

// ========== BỔ SUNG BẰNG AI: rubric / câu hỏi / an toàn / phân hoá → chèn cuối giáo án ==========
if ($('extrasPanel')) {
    $('extrasPanel').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-extra]');
        if (!btn || !currentProject.lessonPlan) return;
        const kind = btn.dataset.extra;
        btn.disabled = true; btn.classList.add('is-busy');
        try {
            const project = currentProject;
            const data = await window.AI4G.api.request('/api/ai/lesson/extra', { method: 'POST', user: currentUser, body: { kind, lesson: lessonBody() }, timeoutMs: 180000 });
            if (project !== currentProject) return;
            const content = $('lessonContent');
            content.querySelector(`section[data-extra="${kind}"]`)?.remove(); // tạo lại thì thay phần cũ
            const sec = document.createElement('section');
            sec.dataset.extra = kind;
            sec.innerHTML = window.AI4G.sanitizeHtml(data.html);
            content.appendChild(sec);
            currentProject.lessonPlan.html = window.AI4G.sanitizeHtml(content.innerHTML);
            sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast('Đã chèn vào giáo án');
            if (currentUser) await saveToFirebase();
        } catch (err) {
            showToast('Chưa tạo được: ' + err.message, 'error');
        } finally {
            btn.disabled = false; btn.classList.remove('is-busy');
        }
    });
}

// ========== BẮT ĐẦU NHANH: điền sẵn bước 1 từ mẫu bài STEAM tái chế ==========
const QUICK_STARTS = [
    { label: 'Xe bóng bay · Vật lí 8', grade: 'THCS', classNo: 8, subject: 'Khoa học tự nhiên 8', name: 'Xe chạy bằng bóng bay – lực đẩy và phản lực', obj: 'Giải thích chuyển động của xe nhờ lực đẩy của khí thoát ra; chế tạo xe từ chai nhựa, nắp chai.' },
    { label: 'Đèn giao thông · Lớp 3', grade: 'TieuHoc', classNo: 3, subject: 'Tự nhiên và Xã hội', name: 'Đèn giao thông từ hộp sữa', obj: 'Nêu ý nghĩa 3 màu đèn; làm mô hình đèn giao thông từ hộp sữa và nắp chai.' },
    { label: 'Chậu cây tự tưới · KHTN 6', grade: 'THCS', classNo: 6, subject: 'Khoa học tự nhiên 6', name: 'Chậu cây tự tưới – hiện tượng mao dẫn', obj: 'Mô tả hiện tượng mao dẫn; chế tạo chậu cây tự tưới từ chai nhựa.' },
    { label: 'Máy lọc nước · Hoá 10', grade: 'THPT', classNo: 10, subject: 'Hoá học 10', name: 'Bộ lọc nước từ chai nhựa', obj: 'Phân biệt lọc cơ học và hấp phụ; lắp bộ lọc bằng sỏi, cát, than hoạt tính.' },
];
if ($('quickStart')) {
    $('quickStart').innerHTML = QUICK_STARTS.map((q, i) => `<button type="button" class="qs-chip" data-qs="${i}">${q.label}</button>`).join('');
    $('quickStart').addEventListener('click', (e) => {
        const q = QUICK_STARTS[e.target.closest('[data-qs]')?.dataset.qs];
        if (!q) return;
        $('grade').value = q.grade; $('classNo').value = q.classNo; $('subject').value = q.subject;
        $('projectName').value = q.name; $('objectives').value = q.obj;
        $('duration').value = q.grade === 'TieuHoc' ? 35 : 45;
        showToast('Đã điền sẵn, thầy cô chỉnh lại nếu cần');
    });
}

// ========== EDIT LESSON ==========
if ($('editLessonBtn')) {
    $('editLessonBtn').addEventListener('click', async () => {
        const content = $('lessonContent');
        const isEditing = content.getAttribute('contenteditable') === 'true';

        if (isEditing) {
            content.setAttribute('contenteditable', 'false');
            $('editLessonBtn').innerHTML = '<i class="ri-edit-line"></i>';
            currentProject.lessonPlan.html = window.AI4G.sanitizeHtml(content.innerHTML);
            content.innerHTML = currentProject.lessonPlan.html;
            try {
                await saveToFirebase();
            } catch (error) {
                showToast('Chưa lưu được chỉnh sửa: ' + error.message, 'error');
            }
        } else {
            content.setAttribute('contenteditable', 'true');
            $('editLessonBtn').innerHTML = '<i class="ri-save-line"></i>';
            content.focus();
            showToast('Chế độ chỉnh sửa');
        }
    });
}

// ========== NAVIGATION TO OPTIONAL FEATURES ==========
function goToWorksheet() {
    currentStep = 4;
    currentProject.currentStep = 4;
    updateStepUI();
}

function goToGrading() {
    currentStep = 5;
    currentProject.currentStep = 5;
    updateStepUI();
}

function backToLesson() {
    currentStep = 3;
    currentProject.currentStep = 3;
    updateStepUI();
}

// Library Modal
if ($('openLibraryBtn')) {
    $('openLibraryBtn').addEventListener('click', () => {
        $('libraryModal').classList.add('active');
    });
}
if ($('closeLibraryBtn')) {
    $('closeLibraryBtn').addEventListener('click', () => {
        $('libraryModal').classList.remove('active');
    });
}

// Close library modal on outside click
if ($('libraryModal')) {
    $('libraryModal').addEventListener('click', (e) => {
        if (e.target === $('libraryModal')) {
            $('libraryModal').classList.remove('active');
        }
    });
}

// ========== WORKSHEET RENDERER & GENERATION ==========
window.renderWorksheetUI = function () {
    const ws = currentProject.worksheet;
    if (!ws || !$('worksheetContent')) return;

    const studentHtml = window.AI4G.sanitizeHtml(ws.student || '');
    const teacherHtml = window.AI4G.sanitizeHtml(ws.teacher || '');
    ws.student = studentHtml;
    ws.teacher = teacherHtml;
    currentProject.currentWorksheetView = currentProject.currentWorksheetView || 'student';
    const isTeacher = currentProject.currentWorksheetView === 'teacher';

    $('worksheetContent').innerHTML = `
        <div style="font-family: 'Baloo 2', Arial, sans-serif;">
            <div style="margin-bottom: 20px; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                <button type="button" id="viewStudentBtn" class="btn ${isTeacher ? 'btn-outline' : 'btn-primary'}">Phiếu Học Sinh</button>
                <button type="button" id="viewTeacherBtn" class="btn ${isTeacher ? 'btn-primary' : 'btn-outline'}">Đáp Án GV</button>
                <button type="button" id="downloadDocxBtn" class="btn btn-success"><i class="ri-file-word-line"></i> Tải DOCX</button>
                <button type="button" id="saveWorksheetBtn" class="btn btn-success"><i class="ri-save-line"></i> Lưu Phiếu BT</button>
            </div>
            <div id="worksheetDisplay" contenteditable="false" style="font-family: 'Baloo 2', Arial, sans-serif;">${isTeacher ? teacherHtml : studentHtml}</div>
        </div>
    `;

    typesetWorksheet();

    $('viewStudentBtn')?.addEventListener('click', () => {
        if ($('worksheetDisplay')?.getAttribute('contenteditable') === 'true') {
            currentProject.worksheet[currentProject.currentWorksheetView] = window.AI4G.sanitizeHtml($('worksheetDisplay').innerHTML);
        }
        currentProject.currentWorksheetView = 'student';
        $('worksheetDisplay').innerHTML = currentProject.worksheet.student;
        $('viewStudentBtn').className = 'btn btn-primary';
        $('viewTeacherBtn').className = 'btn btn-outline';
        typesetWorksheet();
    });

    $('viewTeacherBtn')?.addEventListener('click', () => {
        if ($('worksheetDisplay')?.getAttribute('contenteditable') === 'true') {
            currentProject.worksheet[currentProject.currentWorksheetView] = window.AI4G.sanitizeHtml($('worksheetDisplay').innerHTML);
        }
        currentProject.currentWorksheetView = 'teacher';
        $('worksheetDisplay').innerHTML = currentProject.worksheet.teacher;
        $('viewTeacherBtn').className = 'btn btn-primary';
        $('viewStudentBtn').className = 'btn btn-outline';
        typesetWorksheet();
    });

    $('downloadDocxBtn')?.addEventListener('click', () => {
        const safeTitle = window.AI4G.escapeHtml(currentProject.title || 'Bài học');
        const safeSubject = window.AI4G.escapeHtml(currentProject.subject || '');
        const safeGrade = window.AI4G.escapeHtml(currentProject.grade || '');
        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <style>
                    body { font-family: 'Times New Roman', serif; font-size: 14pt; line-height: 1.5; }
                    h1 { text-align: center; color: #10b981; font-size: 24pt; margin-bottom: 10pt; }
                    h2 { text-align: center; color: #333; font-size: 18pt; margin: 10pt 0; }
                    p { margin: 5pt 0; }
                    table { border-collapse: collapse; width: 100%; margin: 20pt 0; }
                    table, th, td { border: 1px solid black; padding: 8pt; }
                    .page-break { page-break-before: always; }
                </style>
            </head>
            <body>
                <div>
                    <h1>PHIẾU BÀI TẬP</h1>
                    <h2>${safeTitle}</h2>
                    <p style="text-align: center;">Môn: ${safeSubject} - Lớp: ${safeGrade}</p>
                    <hr>
                    ${currentProject.worksheet.student}
                </div>
                ${currentProject.worksheet.teacher ? `
                <div class="page-break">
                    <h1 style="color: #ef4444;">ĐÁP ÁN GIÁO VIÊN</h1>
                    <h2>${safeTitle}</h2>
                    <hr>
                    ${currentProject.worksheet.teacher}
                </div>` : ''}
            </body>
            </html>
        `;

        downloadDocx(htmlContent, `Phiếu bài tập - ${currentProject.title || 'Bài học'}`);
    });

    $('saveWorksheetBtn')?.addEventListener('click', async () => {
        if (!currentUser) {
            showToast('Vui lòng đăng nhập để lưu', 'error');
            return;
        }
        try {
            await saveToFirebase();
            showToast('Đã lưu phiếu bài tập!');
        } catch (e) {
            showToast('Lỗi khi lưu: ' + e.message, 'error');
        }
    });
};

function typesetWorksheet() {
    window.MathJax?.typesetPromise?.([$('worksheetDisplay')]).catch(err => console.warn('MathJax:', err.message));
}

if ($('generateWorksheetBtn')) {
    $('generateWorksheetBtn').addEventListener('click', async () => {
        const status = $('statusWorksheet');
        const wsType = $('wsType').value;
        const wsFocus = $('wsFocus').value;

        setLoading('generateWorksheetBtn', true, 'Đang tạo phiếu...');
        status.textContent = `Đang tạo phiếu ${wsType === 'group' ? 'nhóm' : 'cá nhân'}...`;

        const project = currentProject;
        try {
            const lesson = lessonBody();
            const data = await AI4G.api.worksheet(currentUser, {
                topic: project.title || lesson.topic,
                subject: lesson.subject,
                grade: lesson.grade || lesson.level,
                kind: wsType,
                focus: wsFocus
            });
            if (project !== currentProject) return;

            if (!currentProject.title) {
                currentProject.title = `${currentProject.subject || 'Phiếu bài tập'} - ${currentProject.grade}`;
            }

            currentProject.worksheet = {
                student: sanitizeLearningOutput(data.student),
                teacher: sanitizeLearningOutput(data.teacher),
                type: wsType,
                focus: wsFocus,
                createdAt: Date.now()
            };
            currentProject.currentWorksheetView = 'student';
            currentProject.status = 'worksheet_created';
            currentProject.currentStep = 4;

            window.renderWorksheetUI();

            $('worksheetPreview').style.display = 'block';
            status.innerHTML = '<i class="ri-check-line" aria-hidden="true"></i> Đã tạo xong phiếu bài tập!';
            showToast('Tạo phiếu bài tập thành công!');
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi tạo phiếu: ' + e.message, 'error');
        } finally {
            setLoading('generateWorksheetBtn', false);
        }
    });
}

// ========== EDIT WORKSHEET ==========
if ($('editWorksheetBtn')) {
    $('editWorksheetBtn').addEventListener('click', async () => {
        const display = $('worksheetDisplay') || $('worksheetContent');
        if (!display) return;
        const isEditing = display.getAttribute('contenteditable') === 'true';

        if (isEditing) {
            display.setAttribute('contenteditable', 'false');
            $('editWorksheetBtn').innerHTML = '<i class="ri-edit-line"></i>';
            if (currentProject.worksheet) {
                const viewKey = currentProject.currentWorksheetView === 'teacher' ? 'teacher' : 'student';
                currentProject.worksheet[viewKey] = window.AI4G.sanitizeHtml(display.innerHTML);
                display.innerHTML = currentProject.worksheet[viewKey];
                try {
                    await saveToFirebase();
                } catch (error) {
                    showToast('Chưa lưu được chỉnh sửa: ' + error.message, 'error');
                }
            }
        } else {
            display.setAttribute('contenteditable', 'true');
            $('editWorksheetBtn').innerHTML = '<i class="ri-save-line"></i>';
            display.focus();
            showToast('Chế độ chỉnh sửa');
        }
    });
}

// ========== AI GRADING ==========
let currentGradingPhoto = null;
let gradingPhotoVersion = 0;
let gradingInProgress = false;

function resetGradingPhoto({ clearInput = true } = {}) {
    gradingPhotoVersion++;
    currentGradingPhoto = null;
    if (clearInput && $('assessmentInput')) $('assessmentInput').value = '';
    if ($('studentWorkPreview')) {
        $('studentWorkPreview').removeAttribute('src');
        $('studentWorkPreview').style.display = 'none';
    }
    if ($('gradeBtn')) $('gradeBtn').disabled = true;
    if ($('photoAnonymized')) $('photoAnonymized').checked = false;
}

function updateGradeButton() {
    $('gradeBtn').disabled = gradingInProgress || !currentGradingPhoto || !$('photoAnonymized').checked;
}

$('photoAnonymized')?.addEventListener('change', updateGradeButton);

$('retrySaveGrades')?.addEventListener('click', persistGrades);

async function persistGrades() {
    const button = $('retrySaveGrades');
    const project = currentProject;
    button.disabled = true;
    try {
        await saveToFirebase();
        if (project === currentProject) button.hidden = true;
    } catch (err) {
        if (project !== currentProject) return;
        $('statusGrading').textContent = 'Đã chấm xong. Chưa lưu được kết quả vào thư viện.';
        button.hidden = false;
        showToast(err.message, 'error');
    } finally {
        button.disabled = false;
    }
}

if ($('uploadGradingZone')) {
    $('uploadGradingZone').addEventListener('click', () => {
        $('assessmentInput').click();
    });
}

if ($('assessmentInput')) {
    $('assessmentInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        resetGradingPhoto({ clearInput: false });
        const version = gradingPhotoVersion;
        if (!file) return;

        try {
            const photo = await AI4G.encodePhoto(file, { maxChars: 1_600_000, maxSide: 1280 });
            if (version !== gradingPhotoVersion) return;
            currentGradingPhoto = photo;
            $('studentWorkPreview').src = photo;
            $('studentWorkPreview').style.display = 'block';
            updateGradeButton();
        } catch (err) {
            if (version !== gradingPhotoVersion) return;
            showToast('Không đọc được file ảnh', 'error');
        }
    });
}

if ($('gradeBtn')) {
    $('gradeBtn').addEventListener('click', async () => {
        if (gradingInProgress || !currentGradingPhoto || !$('photoAnonymized').checked) return;
        if (currentProject.gradingResults.length >= 200) {
            showToast('Giáo án đã có 200 kết quả chấm bài.', 'error');
            return;
        }

        const project = currentProject;
        const version = gradingPhotoVersion;
        const label = $('studentName').value.trim();
        const reference = document.createElement('div');
        reference.innerHTML = sanitizeLearningOutput(project.worksheet?.student || '');
        const status = $('statusGrading');
        gradingInProgress = true;
        setLoading('gradeBtn', true, 'AI đang chấm...');
        status.textContent = 'Đang phân tích bài làm...';

        try {
            const result = await AI4G.api.grade(currentUser, {
                context: reference.textContent.trim().slice(0, 1000),
                image_base64: currentGradingPhoto,
                anonymized: true
            });
            if (project !== currentProject || version !== gradingPhotoVersion) return;
            const cleanHtmlResult = sanitizeLearningOutput(result.feedback);
            project.gradingResults.push({
                studentName: label || `Bài ${project.gradingResults.length + 1}`,
                htmlFeedback: cleanHtmlResult,
                gradedAt: Date.now()
            });
            resetGradingPhoto();
            $('studentName').value = '';
            currentProject.status = 'graded';
            currentProject.currentStep = 5;

            if (typeof displayAllGradingResults === 'function') {
                displayAllGradingResults();
            } else {
                $('gradingContent').innerHTML = cleanHtmlResult;
            }
            $('gradingResult').style.display = 'block';
            status.innerHTML = '<i class="ri-check-line" aria-hidden="true"></i> Đã chấm xong!';
            showToast('Chấm bài thành công!');

            await persistGrades();
        } catch (e) {
            console.error(e);
            status.textContent = 'Lỗi: ' + e.message;
            showToast('Lỗi khi chấm bài: ' + e.message, 'error');
        } finally {
            gradingInProgress = false;
            setLoading('gradeBtn', false);
            updateGradeButton();
        }
    });
}

// ========== EXPORT FUNCTIONS (CLEAN HTML) ==========
function downloadDocx(html, title) {
    if (typeof htmlDocx === 'undefined') {
        showToast('Chưa tải được thư viện xuất Word.', 'error');
        return;
    }
    const url = URL.createObjectURL(htmlDocx.asBlob(html));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = title.replace(/[<>:"/\\|?*]/g, '_').slice(0, 180) + '.docx';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

if ($('exportPdfBtn')) {
    $('exportPdfBtn').addEventListener('click', () => {
        if (!currentProject.lessonPlan?.html) {
            showToast('Chưa có nội dung giáo án để xuất', 'error');
            return;
        }
        const element = document.createElement('div');
        element.style.cssText = 'max-width: 800px; margin: 0 auto; padding: 20px; font-family: "Times New Roman", serif;';
        const safeTitle = window.AI4G.escapeHtml(currentProject.title || 'Giáo án');
        const lessonHtml = window.AI4G.sanitizeHtml(currentProject.lessonPlan.html);
        const wsStudent = currentProject.worksheet?.student ? window.AI4G.sanitizeHtml(currentProject.worksheet.student) : '';

        element.innerHTML = `
            <h1 style="text-align:center; text-transform:uppercase; margin-bottom:20px;">${safeTitle}</h1>
            <div style="line-height:1.8;">${lessonHtml}</div>
            ${wsStudent ? `<div style="page-break-before:always; margin-top:30px;"><h2 style="text-align:center; margin-bottom:20px;">PHIẾU BÀI TẬP</h2><div>${wsStudent}</div></div>` : ''}
        `;

        const opt = {
            margin: [15, 15, 15, 15],
            filename: `${currentProject.title || 'Giao_An'}.pdf`,
            image: { type: 'jpeg', quality: 0.95 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                letterRendering: true,
                width: 800
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        };

        if (typeof html2pdf !== 'undefined') {
            html2pdf().set(opt).from(element).save();
            showToast('Đang xuất PDF...');
        } else {
            showToast('Lỗi: Thư viện html2pdf chưa được tải', 'error');
        }
    });
}

if ($('exportDocxBtn')) {
    $('exportDocxBtn').addEventListener('click', () => {
        if (!currentProject.lessonPlan?.html) {
            showToast('Chưa có nội dung giáo án để xuất', 'error');
            return;
        }
        const content = document.createElement('div');
        content.style.cssText = 'max-width: 700px; margin: 0 auto;';

        let fullHtml = window.AI4G.sanitizeHtml(currentProject.lessonPlan.html);

        if (currentProject.worksheet?.student) {
            fullHtml += `<br><br><hr><h2 style="text-align:center; margin:20px 0;">PHIẾU BÀI TẬP</h2>` + window.AI4G.sanitizeHtml(currentProject.worksheet.student);
        }

        content.innerHTML = fullHtml;

        content.querySelectorAll('table').forEach(t => {
            t.setAttribute('border', '1');
            t.style.borderCollapse = 'collapse';
            t.style.width = '100%';
            t.style.maxWidth = '650px';
        });
        content.querySelectorAll('td, th').forEach(c => {
            c.style.border = '1px solid black';
            c.style.padding = '8px';
        });

        const safeTitle = window.AI4G.escapeHtml(currentProject.title || 'Giáo án');
        const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><title>${safeTitle}</title><style>body{font-family:'Times New Roman';font-size:13pt; max-width:700px; margin:0 auto;} table{max-width:650px !important;}</style></head><body>`;
        const footer = "</body></html>";
        const sourceHTML = header + `<h1 style="text-align:center">${safeTitle}</h1>` + content.innerHTML + footer;

        downloadDocx(sourceHTML, currentProject.title || 'Giáo án');
    });
}

// ========== SAVE TO FIRESTORE (UNIFIED ON lesson_projects) ==========
async function saveToFirebase() {
    if (!currentUser) {
        throw new Error('Vui lòng đăng nhập để lưu');
    }

    if (!currentProject.title) {
        currentProject.title = $('projectName')?.value.trim() || `${currentProject.subject || 'Giáo án'} - ${currentProject.grade || 'THCS'}`;
    }

    const project = currentProject;
    const user = currentUser;
    try {
        const projectId = await saveProjectToFirebase();
        if (project !== currentProject || user !== currentUser) return projectId;
        showToast('Đã lưu vào thư viện!');

        if (projectId) {
            window.AI4G.api.rewardLesson(user, 'lesson_projects', projectId)
                .then(window.AI4G.showReward)
                .catch(e => console.warn('Reward:', e.message));
        }

        if (typeof loadProjectLibrary === 'function') {
            loadProjectLibrary();
        }
        return projectId;
    } catch (error) {
        console.error('Save error:', error);
        throw error;
    }
}

if ($('saveLessonBtn')) {
    $('saveLessonBtn').addEventListener('click', async () => {
        if (!currentUser) {
            showToast('Vui lòng đăng nhập để lưu!', 'error');
            return;
        }
        setLoading('saveLessonBtn', true, 'Đang lưu...');
        try {
            await saveToFirebase();
        } catch (error) {
            showToast('Lỗi khi lưu: ' + error.message, 'error');
        } finally {
            setLoading('saveLessonBtn', false);
        }
    });
}

// Search functionality (wired to unified library)
if ($('searchLessons')) {
    $('searchLessons').addEventListener('input', (e) => {
        if (typeof filterAndDisplayLibrary === 'function') {
            filterAndDisplayLibrary(e.target.value);
        }
    });
}

// ========== INITIALIZE ==========
document.addEventListener('DOMContentLoaded', () => {
    updateStepUI();
    console.log('AI4Green Lesson Planner - 3-Step Flow Ready!');
});
// ========== CHỌN DỰ ÁN STEAM TỪ THƯ VIỆN ==========
// Điền sẵn vật liệu, tên bài, trọng tâm STEAM và lưu ý an toàn vào giáo án (nhãn trong core/catalog.js)
(async function initLibraryPicker() {
    const sel = $('libraryProject');
    if (!sel) return;
    const cat = window.AI4G.catalog;
    try {
        const snap = await db.collection('projects').where('status', '==', 'approved').orderBy('created_at', 'desc').limit(100).get();
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.title)
            .sort((a, b) => String(a.title).localeCompare(String(b.title), 'vi'));
        sel.innerHTML = '<option value="">— Không chọn —</option>' + items.map((p) => {
            const t = cat.get(p.id);
            return `<option value="${window.AI4G.escapeHtml(p.id)}">${window.AI4G.escapeHtml(p.title)}${t ? ' · ' + t.steam : ''}</option>`;
        }).join('');
        sel.addEventListener('change', () => {
            const p = items.find((x) => x.id === sel.value);
            const t = p && cat.get(p.id);
            if (!p) { $('libraryHint').textContent = ''; return; }
            const mats = (p.materials_display || []).join(', ');
            if (mats) $('materials').value = mats;
            if ($('projectName') && !$('projectName').value.trim()) $('projectName').value = p.title;
            const extra = t ? [
                `Trọng tâm STEAM: ${t.steam.split('').map((c) => cat.STEAM[c]).join(', ')}; kiến thức: ${t.idea}.`,
                t.risk.length ? `An toàn: ${t.risk.map((r) => cat.RISKS[r].tip).join(' ')}` : '',
            ].filter(Boolean).join(' ') : '';
            if (extra && $('objectives') && !$('objectives').value.includes(extra)) {
                $('objectives').value = ($('objectives').value.trim() + '\n' + extra).trim();
            }
            currentProject.objectives = $('objectives')?.value || currentProject.objectives;
            if (!currentProject.title || currentProject.title.includes(' - ')) currentProject.title = $('projectName')?.value || currentProject.title;
            $('libraryHint').textContent = t ? `${t.idea} · ${t.age[0]}–${t.age[1]} tuổi` : '';
        });
    } catch (e) {
        sel.innerHTML = '<option value="">— Không tải được thư viện —</option>';
    }
})();
