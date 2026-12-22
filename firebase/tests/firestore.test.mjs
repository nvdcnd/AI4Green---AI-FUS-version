import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
    arrayUnion, collection, doc, getDoc, getDocs, limit, orderBy, query,
    serverTimestamp, setDoc, updateDoc, where, writeBatch
} from 'firebase/firestore';

let env;
const projectId = 'demo-ai4green';
const member = uid => env.authenticatedContext(uid, { email_verified: true }).firestore();
const guest = () => env.unauthenticatedContext().firestore();
const admin = () => env.authenticatedContext('admin', {
    email_verified: true,
    email: 'doducquyetlop5a@gmail.com'
}).firestore();

before(async () => {
    env = await initializeTestEnvironment({
        projectId,
        firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') }
    });
});
beforeEach(() => env.clearFirestore());
after(() => env?.cleanup());

test('hồ sơ chỉ mở cho chủ tài khoản và admin', async () => {
    const alice = member('alice');
    const profile = doc(alice, 'users/alice');
    await assertSucceeds(setDoc(profile, { displayName: 'Greenie', email: 'private@example.test' }));
    await assertSucceeds(getDoc(profile));
    await assertFails(getDoc(doc(member('bob'), 'users/alice')));
    await assertFails(getDocs(collection(member('bob'), 'users')));
    await assertFails(updateDoc(profile, { coins: 300 }));
    await assertSucceeds(updateDoc(profile, { displayName: 'Greenie Xanh' }));
    assert.equal((await assertSucceeds(getDoc(doc(admin(), 'users/alice')))).data().displayName, 'Greenie Xanh');
});

for (const name of ['posts', 'projects']) {
    test(`${name}: gửi chờ duyệt, lọc công khai, tác giả xem trạng thái`, async () => {
        const alice = member('alice');
        const ref = doc(alice, name, 'one');
        const candidate = {
            title: 'Dự án xanh', summary: 'Dùng lại bìa cứng', author_id: 'alice',
            created_at: serverTimestamp(), likes: [], executions: 0
        };
        await assertFails(setDoc(ref, { ...candidate, status: 'approved' }));
        await assertSucceeds(setDoc(ref, { ...candidate, status: 'pending' }));
        await assertFails(getDoc(doc(guest(), name, 'one')));
        const ownerQuery = query(collection(alice, name), where('author_id', '==', 'alice'));
        assert.equal((await assertSucceeds(getDocs(ownerQuery))).size, 1);
        await assertFails(updateDoc(ref, { status: 'approved' }));
        await assertFails(updateDoc(ref, { summary: 'Tác giả đã sửa nội dung đang được xem xét' }));
        await assertFails(getDocs(collection(guest(), name)));
        const publicQuery = query(collection(guest(), name), where('status', '==', 'approved'),
            orderBy('created_at', 'desc'), limit(50));
        assert.equal((await assertSucceeds(getDocs(publicQuery))).size, 0);

        const adminRef = doc(admin(), name, 'one');
        await assertSucceeds(updateDoc(adminRef, { status: 'approved', approved_at: serverTimestamp() }));
        assert.equal((await assertSucceeds(getDocs(publicQuery))).size, 1);
        await assertSucceeds(updateDoc(doc(member('bob'), name, 'one'), { likes: arrayUnion('bob') }));
        await assertFails(updateDoc(ref, { summary: 'Nội dung khác sau khi được duyệt' }));
        await assertSucceeds(updateDoc(adminRef, { status: 'rejected' }));
        await assertFails(getDoc(doc(guest(), name, 'one')));
        assert.equal((await assertSucceeds(getDocs(publicQuery))).size, 0);
    });
}

test('tài khoản chưa xác minh không gửi bài', async () => {
    const unverified = env.authenticatedContext('alice', { email_verified: false }).firestore();
    await assertFails(setDoc(doc(unverified, 'posts/one'), {
        title: 'Dự án xanh', summary: 'Dùng lại bìa cứng', author_id: 'alice',
        created_at: serverTimestamp(), likes: [], executions: 0, status: 'pending'
    }));
});

test('giáo án và các kết quả chấm có cùng chủ sở hữu', async () => {
    const alice = member('alice');
    const ref = doc(alice, 'lesson_projects/one');
    const result = doc(alice, 'lesson_projects/one/grades/first');
    const batch = writeBatch(alice);
    batch.set(ref, { authorId: 'alice', title: 'Khoa học', revision: 1 });
    batch.set(result, { studentName: 'Bài 01', htmlFeedback: '<p>Tốt</p>' });
    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(result));

    const bob = member('bob');
    await assertFails(getDoc(doc(bob, result.path)));
    await assertFails(setDoc(doc(bob, result.path), { studentName: 'Khác' }));
    await assertFails(updateDoc(ref, { authorId: 'bob' }));

    const removal = writeBatch(alice);
    removal.delete(result);
    removal.delete(ref);
    await assertSucceeds(removal.commit());
    await assertFails(setDoc(result, { studentName: 'Sau khi xoá' }));
});

test('thư viện tìm được cả hai định dạng người sở hữu của giáo án cũ', async () => {
    await env.withSecurityRulesDisabled(async context => {
        const db = context.firestore();
        await setDoc(doc(db, 'lessons/legacy'), { uid: 'alice', lessonHtml: '<p>Bản cũ</p>' });
        await setDoc(doc(db, 'lessons/newer'), { authorId: 'alice', lessonHtml: '<p>Bản mới hơn</p>' });
    });
    const alice = member('alice');
    for (const field of ['uid', 'authorId']) {
        const own = query(collection(alice, 'lessons'), where(field, '==', 'alice'), limit(100));
        assert.equal((await assertSucceeds(getDocs(own))).size, 1);
    }
    await assertFails(getDoc(doc(member('bob'), 'lessons/newer')));
});
