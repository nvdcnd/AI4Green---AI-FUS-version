/* =========================================
   LESSON PROJECT MANAGER
   Unified Firebase integration for lesson_projects + legacy lessons
   ========================================= */

window.allLibraryItems = [];
const projectSaveQueues = new WeakMap();
const pendingProjectRefs = new WeakMap();

function sanitizeLearningOutput(html) {
    if (!window.DOMPurify) return window.AI4G.escapeHtml(html);
    return DOMPurify.sanitize(String(html || ""), {
        ALLOWED_TAGS: ["div", "section", "p", "br", "hr", "b", "strong", "i", "em", "u",
            "h1", "h2", "h3", "h4", "h5", "h6", "ol", "ul", "li", "table",
            "thead", "tbody", "tr", "th", "td", "caption", "span", "sup", "sub"],
        ALLOWED_ATTR: ["colspan", "rowspan", "scope", "border"]
    });
}

/**
 * Tách nội dung Phiếu Học Sinh / Đáp Án GV (tương thích ngược với dữ liệu cũ chứa delimiter)
 */
function normalizeWorksheetObj(ws) {
    if (!ws) return null;
    let student = ws.student || '';
    let teacher = ws.teacher || '';
    const rawHtml = String(ws.html || '');

    if ((!student || !teacher) && rawHtml.includes('===STUDENT_VERSION===')) {
        const sMatch = rawHtml.match(/===STUDENT_VERSION===([\s\S]*?)===END_STUDENT===/);
        const tMatch = rawHtml.match(/===TEACHER_VERSION===([\s\S]*?)===END_TEACHER===/);
        if (sMatch) student = sMatch[1].trim();
        if (tMatch) teacher = tMatch[1].trim();
    }
    if (!student && rawHtml && !rawHtml.includes('===STUDENT_VERSION===')) {
        student = rawHtml;
    }

    return {
        student: window.AI4G.sanitizeHtml(student),
        teacher: window.AI4G.sanitizeHtml(teacher),
        type: ws.type || 'individual',
        focus: ws.focus || '',
        createdAt: ws.createdAt || Date.now()
    };
}

/**
 * Save current project to Firestore (`lesson_projects`)
 * @returns {Promise<string>} Project ID
 */
function saveProjectToFirebase() {
    const project = currentProject;
    const user = currentUser;
    const previous = projectSaveQueues.get(project) || Promise.resolve();
    const pending = previous.catch(() => {}).then(() => writeProject(project, user));
    projectSaveQueues.set(project, pending);
    return pending;
}

async function writeProject(project, user) {
    if (!user || currentUser?.uid !== user.uid) {
        throw new Error('Vui lòng đăng nhập để lưu dự án');
    }

    const cleanWorksheet = project.worksheet ? normalizeWorksheetObj(project.worksheet) : null;
    const cleanLessonPlan = project.lessonPlan ? {
        ...project.lessonPlan,
        html: window.AI4G.sanitizeHtml(project.lessonPlan.html || '')
    } : null;
    const timestamp = firebase.firestore.FieldValue.serverTimestamp();
    const revision = project._revision || 0;
    const existing = project.id && project._source !== 'lessons';
    const ref = existing ? db.collection('lesson_projects').doc(project.id)
        : pendingProjectRefs.get(project) || db.collection('lesson_projects').doc();
    if (!existing) pendingProjectRefs.set(project, ref);
    const projectData = {
        title: project.title,
        grade: project.grade,
        classNo: project.classNo || '',
        duration: Number(project.duration) || 45,
        subject: project.subject,
        objectives: project.objectives,
        materials: project.materials,
        status: project.status || 'draft',
        currentStep: project.currentStep || 1,
        lessonPlan: cleanLessonPlan,
        worksheet: cleanWorksheet,
        teacherNotes: project.teacherNotes || '',
        authorId: user.uid,
        authorName: user.displayName || '',
        updatedAt: timestamp,
        revision: revision + 1
    };
    const bytes = new TextEncoder().encode(JSON.stringify(projectData)).length;
    if (bytes > 800_000) throw new Error("Giáo án và phiếu bài tập quá dài để lưu. Hãy rút gọn nội dung.");

    const grades = ref.collection('grades');
    const storedIds = project._storedGradeIds || new Set();
    const retainedIds = new Set();
    const additions = [];
    for (const result of project.gradingResults || []) {
        const gradeRef = result._id ? grades.doc(result._id) : grades.doc();
        result._id = gradeRef.id;
        retainedIds.add(gradeRef.id);
        if (!storedIds.has(gradeRef.id)) {
            const { _id, ...payload } = result;
            additions.push([gradeRef, payload]);
        }
    }
    const removals = [...storedIds].filter(id => !retainedIds.has(id));
    if (additions.length + removals.length >= 500) throw new Error("Có quá nhiều kết quả thay đổi trong một lần lưu.");

    await db.runTransaction(async txn => {
        const stored = await txn.get(ref);
        if (Boolean(existing) !== stored.exists || (stored.data()?.revision || 0) !== revision) {
            throw new Error("Giáo án đã thay đổi ở phiên khác. Hãy mở lại từ thư viện.");
        }
        if (existing) {
            txn.update(ref, { ...projectData, gradingResults: firebase.firestore.FieldValue.delete() });
        } else {
            txn.set(ref, { ...projectData, createdAt: timestamp, lastOpenedAt: timestamp });
        }
        for (const [gradeRef, payload] of additions) txn.set(gradeRef, payload);
        for (const id of removals) txn.delete(grades.doc(id));
    });

    project.id = ref.id;
    project._source = 'lesson_projects';
    project._revision = revision + 1;
    project._storedGradeIds = retainedIds;
    pendingProjectRefs.delete(project);
    return ref.id;
}

/**
 * Load project from Firestore (`lesson_projects` or legacy `lessons`)
 * @param {string} projectId
 * @param {string} source - 'lesson_projects' | 'lessons'
 */
async function loadProjectFromFirebase(projectId, source = 'lesson_projects') {
    try {
        const colName = source === 'lessons' ? 'lessons' : 'lesson_projects';
        const docSnap = await db.collection(colName).doc(projectId).get();

        if (!docSnap.exists) {
            throw new Error('Giáo án không tồn tại hoặc đã bị xoá');
        }

        const data = docSnap.data();
        const storedGrades = colName === 'lesson_projects'
            ? (await docSnap.ref.collection('grades').get()).docs : [];

        if (colName === 'lessons') {
            const wsRaw = data.worksheetHtml
                ? { html: data.worksheetHtml, student: data.worksheetStudent || '', teacher: data.worksheetTeacher || '' }
                : (data.worksheetStudent || data.worksheetTeacher
                    ? { student: data.worksheetStudent || '', teacher: data.worksheetTeacher || '' }
                    : null);

            currentProject = {
                id: docSnap.id,
                _source: 'lessons',
                title: data.title || '',
                grade: data.grade || 'THCS',
                classNo: data.classNo || '',
                duration: Number(data.duration) || 45,
                subject: data.subject || '',
                objectives: data.objectives || '',
                materials: data.materials || '',
                status: wsRaw ? 'worksheet_created' : 'lesson_created',
                currentStep: 3,
                lessonPlan: data.lessonHtml ? { html: window.AI4G.sanitizeHtml(data.lessonHtml), createdAt: window.AI4G.toMillis(data.createdAt) } : null,
                worksheet: normalizeWorksheetObj(wsRaw),
                gradingResults: [],
                teacherNotes: '',
                authorId: data.authorId || data.uid || currentUser?.uid || null,
                authorName: currentUser?.displayName || null,
                createdAt: window.AI4G.toMillis(data.createdAt),
                updatedAt: window.AI4G.toMillis(data.createdAt),
                lastOpenedAt: Date.now()
            };
        } else {
            currentProject = {
                id: docSnap.id,
                _source: 'lesson_projects',
                title: data.title || '',
                grade: data.grade || 'THCS',
                classNo: data.classNo || '',
                duration: Number(data.duration) || 45,
                subject: data.subject || '',
                objectives: data.objectives || '',
                materials: data.materials || '',
                status: data.status || 'draft',
                currentStep: data.currentStep || 3,
                lessonPlan: data.lessonPlan ? {
                    ...data.lessonPlan,
                    html: window.AI4G.sanitizeHtml(data.lessonPlan.html || '')
                } : null,
                worksheet: normalizeWorksheetObj(data.worksheet),
                gradingResults: [
                    ...(Array.isArray(data.gradingResults) ? data.gradingResults : []),
                    ...storedGrades.map(grade => ({ ...grade.data(), _id: grade.id }))
                ].sort((a, b) => window.AI4G.toMillis(a.gradedAt) - window.AI4G.toMillis(b.gradedAt)),
                _revision: data.revision || 0,
                _storedGradeIds: new Set(storedGrades.map(grade => grade.id)),
                teacherNotes: data.teacherNotes || '',
                authorId: data.authorId,
                authorName: data.authorName,
                createdAt: window.AI4G.toMillis(data.createdAt),
                updatedAt: window.AI4G.toMillis(data.updatedAt),
                lastOpenedAt: window.AI4G.toMillis(data.lastOpenedAt)
            };

            db.collection('lesson_projects').doc(projectId).update({
                lastOpenedAt: firebase.firestore.FieldValue.serverTimestamp()
            }).catch(() => {});
        }

        restoreProjectState();
        showToast('Đã mở giáo án: ' + currentProject.title);
    } catch (error) {
        console.error('Error loading project:', error);
        showToast('Lỗi: ' + error.message, 'error');
    }
}

/**
 * Restore UI state from currentProject
 */
function restoreProjectState() {
    resetGradingPhoto();
    $('retrySaveGrades').hidden = true;
    $('studentName').value = '';
    if ($('projectName')) $('projectName').value = currentProject.title || '';
    if ($('grade')) $('grade').value = currentProject.grade || 'THCS';
    if ($('classNo')) $('classNo').value = currentProject.classNo || '';
    if ($('duration')) $('duration').value = currentProject.duration || 45;
    if ($('subject')) $('subject').value = currentProject.subject || '';
    if ($('objectives')) $('objectives').value = currentProject.objectives || '';
    if ($('materials')) $('materials').value = currentProject.materials || '';

    // Restore lesson plan
    if (currentProject.lessonPlan && currentProject.lessonPlan.html) {
        if ($('lessonTitle')) $('lessonTitle').textContent = currentProject.title || 'Giáo Án';
        if ($('lessonContent')) {
            $('lessonContent').innerHTML = window.AI4G.sanitizeHtml(currentProject.lessonPlan.html);
        }
        if ($('lessonPreview')) $('lessonPreview').style.display = 'block';
        if ($('extrasPanel')) $('extrasPanel').hidden = false;
        if ($('completionActions')) $('completionActions').style.display = 'block';
        if ($('saveLessonBtn')) $('saveLessonBtn').style.display = 'inline-flex';
    } else {
        if ($('lessonPreview')) $('lessonPreview').style.display = 'none';
        if ($('extrasPanel')) $('extrasPanel').hidden = true;
        if ($('completionActions')) $('completionActions').style.display = 'none';
    }

    // Restore worksheet via unified renderer
    if (currentProject.worksheet && (currentProject.worksheet.student || currentProject.worksheet.teacher)) {
        if ($('wsType')) $('wsType').value = currentProject.worksheet.type || 'individual';
        if ($('wsFocus')) $('wsFocus').value = currentProject.worksheet.focus || '';
        if (typeof window.renderWorksheetUI === 'function') {
            window.renderWorksheetUI();
        }
        if ($('worksheetPreview')) $('worksheetPreview').style.display = 'block';
    } else {
        if ($('worksheetPreview')) $('worksheetPreview').style.display = 'none';
    }

    // Restore grading results
    if (currentProject.gradingResults && currentProject.gradingResults.length > 0) {
        displayAllGradingResults();
        if ($('gradingResult')) $('gradingResult').style.display = 'block';
    } else {
        if ($('gradingResult')) $('gradingResult').style.display = 'none';
    }

    // Jump safely to current step (supports steps 1..5)
    const targetStep = Number(currentProject.currentStep) || 3;
    currentStep = (targetStep >= 1 && targetStep <= 5) ? targetStep : 3;
    updateStepUI();
}

/**
 * Delete project from Firestore
 */
async function deleteProjectFromFirebase(projectId, source = 'lesson_projects') {
    if (!(await AI4G.confirm({
        title: "Xoá giáo án?",
        message: "Bạn có chắc muốn xoá giáo án này khỏi thư viện? Hành động này không thể hoàn tác.",
        confirmText: "Xoá",
        danger: true
    }))) {
        return;
    }

    try {
        const colName = source === 'lessons' ? 'lessons' : 'lesson_projects';
        const ref = db.collection(colName).doc(projectId);
        if (colName === 'lessons') {
            await ref.delete();
        } else {
            const project = await ref.get();
            if (!project.exists) throw new Error('Giáo án đã bị xoá.');
            const grades = await ref.collection('grades').get();
            await db.runTransaction(async txn => {
                const latest = await txn.get(ref);
                if (latest.data()?.revision !== project.data().revision || !latest.exists) {
                    throw new Error('Giáo án vừa thay đổi. Hãy tải lại thư viện trước khi xoá.');
                }
                for (const grade of grades.docs) txn.delete(grade.ref);
                txn.delete(ref);
            });
        }
        showToast('Đã xóa giáo án');

        if (currentProject.id === projectId) {
            resetWorkflow();
        }
        loadProjectLibrary();
    } catch (error) {
        console.error('Error deleting project:', error);
        showToast('Lỗi: ' + error.message, 'error');
    }
}

/**
 * Load all projects from both `lesson_projects` and legacy `lessons`
 */
async function loadProjectLibrary() {
    if (!currentUser) return;

    const container = $('historyList');
    try {
        const [projSnap, legacyByUid, legacyByAuthor] = await Promise.all([
            db.collection('lesson_projects').where('authorId', '==', currentUser.uid).get(),
            db.collection('lessons').where('uid', '==', currentUser.uid).limit(100).get().catch(() => ({ docs: [] })),
            db.collection('lessons').where('authorId', '==', currentUser.uid).limit(100).get().catch(() => ({ docs: [] }))
        ]);

        const items = [];
        const seenTitles = new Set();

        projSnap.docs.forEach(d => {
            const raw = d.data();
            const updatedMs = window.AI4G.toMillis(raw.updatedAt) || window.AI4G.toMillis(raw.createdAt);
            items.push({
                id: d.id,
                source: 'lesson_projects',
                title: raw.title || 'Giáo án chưa đặt tên',
                subject: raw.subject || 'Chưa rõ môn',
                grade: raw.grade || 'THCS',
                duration: raw.duration || 45,
                status: raw.status || 'lesson_created',
                updatedAt: updatedMs
            });
            if (raw.title) seenTitles.add(`${raw.title}__${raw.subject || ''}__${raw.grade || ''}`);
        });

        const legacyDocs = new Map([...legacyByUid.docs, ...legacyByAuthor.docs].map(doc => [doc.id, doc]));
        legacyDocs.forEach(d => {
            const raw = d.data();
            const sig = `${raw.title || ''}__${raw.subject || ''}__${raw.grade || ''}`;
            if (seenTitles.has(sig)) return; // tránh hiển thị trùng bản cũ đã có trong lesson_projects
            const createdMs = window.AI4G.toMillis(raw.createdAt);
            items.push({
                id: d.id,
                source: 'lessons',
                title: raw.title || 'Giáo án đã lưu',
                subject: raw.subject || 'Chưa rõ môn',
                grade: raw.grade || 'THCS',
                duration: raw.duration || 45,
                status: raw.worksheetHtml ? 'worksheet_created' : 'lesson_created',
                updatedAt: createdMs
            });
        });

        items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        window.allLibraryItems = items;

        const searchVal = ($('searchLessons')?.value || '').toLowerCase().trim();
        if (searchVal) {
            filterAndDisplayLibrary(searchVal);
        } else {
            displayProjectLibrary(items);
        }
    } catch (error) {
        console.error('Error loading projects:', error);
        if (container) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="ri-error-warning-line" style="font-size: 3rem; color: #e74c3c;"></i>
                    <p>Lỗi tải thư viện: ${escapeHtml(error.message)}</p>
                    <button type="button" id="retryLoadLibraryBtn" class="btn btn-primary" style="margin-top: 10px;">
                        <i class="ri-refresh-line"></i> Thử lại
                    </button>
                </div>
            `;
            $('retryLoadLibraryBtn')?.addEventListener('click', loadProjectLibrary);
        }
    }
}

function filterAndDisplayLibrary(term) {
    const q = String(term || '').toLowerCase().trim();
    if (!q) {
        displayProjectLibrary(window.allLibraryItems);
        return;
    }
    const filtered = window.allLibraryItems.filter(item =>
        (item.title || '').toLowerCase().includes(q) ||
        (item.subject || '').toLowerCase().includes(q) ||
        (item.grade || '').toLowerCase().includes(q)
    );
    displayProjectLibrary(filtered, true);
}

/**
 * Display projects in library modal
 */
function displayProjectLibrary(projects, isFiltered = false) {
    const container = $('historyList');
    if (!container) return;

    if (!projects || projects.length === 0) {
        container.innerHTML = `
            <p class="empty-state">
                <i class="ri-${isFiltered ? 'search' : 'inbox'}-line"></i>
                ${isFiltered ? 'Không tìm thấy giáo án phù hợp' : 'Chưa có giáo án nào được lưu'}
            </p>
        `;
        return;
    }

    container.innerHTML = projects.map(project => {
        const st = escapeHtml(project.status || 'draft');
        const safeId = escapeHtml(project.id);
        const safeSource = escapeHtml(project.source || 'lesson_projects');
        return `
        <div class="project-card" data-lib-open="${safeId}" data-lib-source="${safeSource}">
            <div class="project-header">
                <h4>${escapeHtml(project.title)}</h4>
                <span class="project-status status-${st}">
                    ${escapeHtml(getStatusLabel(project.status))}
                </span>
            </div>
            <div class="project-meta">
                <span><i class="ri-book-line"></i> ${escapeHtml(project.subject)}</span>
                <span><i class="ri-time-line"></i> ${Number(project.duration) || 45} phút</span>
                <span><i class="ri-graduation-cap-line"></i> ${escapeHtml(project.grade)}</span>
            </div>
            <div class="project-progress">
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${getProgressPercent(project.status)}%"></div>
                </div>
                <span class="progress-text">${escapeHtml(getProgressText(project.status))}</span>
            </div>
            <div class="project-actions">
                <button type="button" data-lib-act="open" data-id="${safeId}" data-source="${safeSource}" class="btn-sm btn-primary">
                    <i class="ri-play-line"></i> Tiếp tục
                </button>
                <button type="button" data-lib-act="delete" data-id="${safeId}" data-source="${safeSource}" class="btn-sm btn-danger" aria-label="Xoá giáo án">
                    <i class="ri-delete-bin-line"></i>
                </button>
            </div>
            <div class="project-footer">
                <small>Cập nhật: ${escapeHtml(formatProjectDate(project.updatedAt))}</small>
            </div>
        </div>`;
    }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
    const container = $('historyList');
    if (container) {
        container.addEventListener('click', (e) => {
            const actBtn = e.target.closest('button[data-lib-act]');
            if (actBtn) {
                e.stopPropagation();
                const id = actBtn.dataset.id;
                const source = actBtn.dataset.source;
                if (actBtn.dataset.libAct === 'open') openProject(id, source);
                else if (actBtn.dataset.libAct === 'delete') deleteProjectFromFirebase(id, source);
                return;
            }
            const card = e.target.closest('.project-card[data-lib-open]');
            if (card) {
                openProject(card.dataset.libOpen, card.dataset.libSource);
            }
        });
    }

    const gradingBox = $('gradingContent');
    if (gradingBox) {
        gradingBox.addEventListener('click', (e) => {
            const delBtn = e.target.closest('button[data-del-grade]');
            if (delBtn) {
                const idx = parseInt(delBtn.dataset.delGrade, 10);
                if (!isNaN(idx)) deleteGradingResult(idx);
                return;
            }
            if (e.target.closest('button[data-add-student]')) {
                addAnotherStudent();
            }
        });
    }
});

async function openProject(projectId, source = 'lesson_projects') {
    if ($('libraryModal')) {
        $('libraryModal').classList.remove('active');
    }
    await loadProjectFromFirebase(projectId, source);
}

// ========== HELPER FUNCTIONS ==========

function getStatusLabel(status) {
    const labels = {
        'draft': 'Nháp',
        'lesson_created': 'Đã có giáo án',
        'worksheet_created': 'Đã có phiếu BT',
        'graded': 'Đã chấm bài',
        'completed': 'Hoàn thành'
    };
    return labels[status] || 'Nháp';
}

function getProgressPercent(status) {
    const percents = {
        'draft': 20,
        'lesson_created': 45,
        'worksheet_created': 75,
        'graded': 100,
        'completed': 100
    };
    return percents[status] || 20;
}

function getProgressText(status) {
    return getStatusLabel(status);
}

function formatProjectDate(timestamp) {
    const ms = window.AI4G.toMillis(timestamp);
    if (!ms) return 'Vừa xong';

    const diff = Date.now() - ms;
    if (diff < 60000) return 'Vừa xong';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} phút trước`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} giờ trước`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)} ngày trước`;
    return new Date(ms).toLocaleDateString('vi-VN');
}

function escapeHtml(text) {
    return window.AI4G.escapeHtml(text);
}

// ========== ENHANCED GRADING FUNCTIONS ==========

/**
 * Display all grading results (supports both qualitative HTML feedback and legacy structured scores)
 */
function displayAllGradingResults() {
    const container = $('gradingContent');
    if (!container) return;

    const results = Array.isArray(currentProject.gradingResults) ? currentProject.gradingResults : [];

    if (results.length === 0) {
        container.innerHTML = '<p class="empty-state">Chưa có kết quả chấm bài nào</p>';
        return;
    }

    const numericScores = results.filter(r => typeof r.score === 'number');
    const avgHtml = numericScores.length > 0
        ? `<p class="average-score">Điểm trung bình: <strong>${(numericScores.reduce((s, r) => s + r.score, 0) / numericScores.length).toFixed(1)}/10</strong></p>`
        : `<p class="average-score">Đánh giá định tính theo chuẩn phát triển phẩm chất & năng lực</p>`;

    container.innerHTML = `
        <div class="grading-summary">
            <h4><i class="ri-file-list-3-line"></i> Đã chấm: ${results.length} bài</h4>
            ${avgHtml}
        </div>
        
        <div class="grading-list">
            ${results.map((result, index) => {
                const imgSrc = window.AI4G.safeUrl(result.imageUrl);
                const bodyContent = result.htmlFeedback
                    ? window.AI4G.sanitizeHtml(result.htmlFeedback)
                    : `
                        <div class="feedback-section">
                            <h6><i class="ri-chat-3-line"></i> Nhận xét:</h6>
                            <p>${escapeHtml(result.feedback || 'Đã hoàn thành đánh giá')}</p>
                        </div>
                        ${Array.isArray(result.strengths) && result.strengths.length > 0 ? `
                            <div class="strengths-section">
                                <h6><i class="ri-thumb-up-line"></i> Điểm mạnh:</h6>
                                <ul>${result.strengths.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
                            </div>
                        ` : ''}
                        ${Array.isArray(result.improvements) && result.improvements.length > 0 ? `
                            <div class="improvements-section">
                                <h6><i class="ri-lightbulb-line"></i> Cần cải thiện:</h6>
                                <ul>${result.improvements.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>
                            </div>
                        ` : ''}
                    `;

                return `
                <div class="grading-item">
                    <div class="grading-header">
                        <h5><i class="ri-user-line"></i> ${escapeHtml(result.studentName || `Học sinh ${index + 1}`)}</h5>
                        ${typeof result.score === 'number' ? `<span class="score-badge">${result.score}/10</span>` : ''}
                    </div>
                    ${imgSrc ? `
                        <div class="grading-image">
                            <img src="${escapeHtml(imgSrc)}" alt="Bài làm" style="max-width: 220px; border-radius: 8px;">
                        </div>
                    ` : ''}
                    <div class="grading-body">${bodyContent}</div>
                    <div class="grading-footer">
                        <small><i class="ri-time-line"></i> ${escapeHtml(formatProjectDate(result.gradedAt))}</small>
                        <button type="button" data-del-grade="${index}" class="btn-sm btn-danger">
                            <i class="ri-delete-bin-line"></i> Xóa
                        </button>
                    </div>
                </div>`;
            }).join('')}
        </div>
        
        <button type="button" class="btn btn-primary" data-add-student style="margin-top: 20px;">
            <i class="ri-add-line"></i> Chấm thêm bài khác
        </button>
    `;
}

async function deleteGradingResult(index) {
    const project = currentProject;
    const result = project.gradingResults[index];
    if (!result) return;
    if (!(await AI4G.confirm({ title: "Xoá kết quả chấm?", message: "Kết quả chấm này sẽ bị xoá vĩnh viễn.", confirmText: "Xoá", danger: true }))) {
        return;
    }

    if (project !== currentProject) return;
    const position = project.gradingResults.indexOf(result);
    if (position < 0) return;
    const previousStatus = project.status;
    project.gradingResults.splice(position, 1);

    if (currentProject.gradingResults.length === 0) {
        currentProject.status = currentProject.worksheet ? 'worksheet_created' : 'lesson_created';
    }

    try {
        await saveProjectToFirebase();
    } catch (error) {
        project.gradingResults.splice(position, 0, result);
        project.status = previousStatus;
        showToast('Chưa xoá được kết quả: ' + error.message, 'error');
        return;
    }
    if (project === currentProject) displayAllGradingResults();
    showToast('Đã xóa kết quả chấm');
}

function addAnotherStudent() {
    if ($('studentName')) $('studentName').value = '';
    resetGradingPhoto();
    if ($('uploadGradingZone')) $('uploadGradingZone').style.display = 'flex';
    showToast('Sẵn sàng chấm bài tiếp theo');
}

console.log('Project Manager loaded');
