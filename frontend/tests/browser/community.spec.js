const { test, expect } = require('@playwright/test');

const appModule = 'export const initializeApp = () => ({});';
const authModule = `
  const user = { uid: 'student', displayName: 'Greenie', emailVerified: true, getIdToken: async () => 'test' };
  export const getAuth = () => ({ currentUser: user });
  export class GoogleAuthProvider {}
  export const onAuthStateChanged = (_, callback) => queueMicrotask(() => callback(user));
  export const signInWithPopup = async () => ({ user });
  export const signOut = async () => {};
`;
const firestoreModule = `
  const docs = new Map([['users/student', { displayName: 'Greenie', xp: 0 }]]);
  const snapshot = (name, row) => ({ id: name.split('/').pop(), data: () => row, exists: () => !!row });
  export const getFirestore = () => ({});
  export const collection = (_, name) => ({ name, filters: [] });
  export const query = (ref, ...filters) => ({ ...ref, filters: filters.filter(Boolean) });
  export const where = (field, operator, value) => [field, value];
  export const limit = () => null;
  export const orderBy = () => null;
  export const doc = (_, name, id) => name + '/' + id;
  export const getDoc = async ref => snapshot(ref, docs.get(ref));
  export const getDocs = async ref => ({
    docs: [...docs.entries()].filter(([path, row]) => path.startsWith(ref.name + '/')
        && ref.filters.every(([key, value]) => row[key] === value))
      .map(([path, row]) => snapshot(path, row))
  });
  export const addDoc = async (ref, data) => {
    docs.set(ref.name + '/new', data);
    window.lastSubmittedPost = data;
    return { id: 'new' };
  };
  export const serverTimestamp = () => Date.now();
  export const setDoc = async (ref, data) => docs.set(ref, data);
  export const updateDoc = setDoc;
  export const arrayUnion = () => {};
  export const arrayRemove = () => {};
`;

test('ảnh cộng đồng được nén và bài mới chỉ xuất hiện trong hồ sơ chờ duyệt', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route(/^https:\/\//, route => route.abort());
  await page.route(/\/firebasejs\/13\.5\.1\/firebase-(app|auth|firestore)\.js$/, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    const modules = {
      'firebase-app.js': appModule,
      'firebase-auth.js': authModule,
      'firebase-firestore.js': firestoreModule,
    };
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'text/javascript',
      body: modules[name],
    });
  });
  await page.route('http://localhost:8000/**', route => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, ngrok-skip-browser-warning',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    return route.fulfill({ headers, json: { entries: [], displayName: 'Greenie' } });
  });

  await page.goto('/community/');
  await page.locator('#navQuickPost').click();
  await page.locator('#quickPostCaption').fill('Một mô hình từ bìa cứng');
  await page.locator('#quickPostImageInput').setInputFiles({
    name: 'mo-hinh.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWSUAAAAASUVORK5CYII=', 'base64'),
  });
  await page.locator('#quickPostSubmitBtn').click();
  await expect(page.locator('#myPostList')).toContainText('Chờ duyệt');
  await expect(page.locator('#myPostList')).toContainText('Một mô hình từ bìa cứng');
  await expect(page.locator('#feedList')).not.toContainText('Một mô hình từ bìa cứng');
  expect(await page.evaluate(() => window.lastSubmittedPost)).toMatchObject({
    author_id: 'student',
    status: 'pending',
    image_url: expect.stringMatching(/^data:image\/jpeg;base64,/),
  });
  expect(pageErrors).toEqual([]);
});
