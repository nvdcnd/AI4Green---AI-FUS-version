const assert = require('node:assert/strict');
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadClient(fetch) {
  const window = {
    location: new URL('https://ai4greenn.pages.dev/detect/'),
    localStorage: { getItem: () => 'https://unrelated.example' },
  };
  const context = vm.createContext({ window, fetch, URL, AbortController, setTimeout, clearTimeout });
  for (const script of ['config.js', 'api.js']) {
    vm.runInContext(readFileSync(path.join(__dirname, '../assets/js/core', script), 'utf8'), context);
  }
  return window.AI4G;
}

test('token Firebase luôn đến địa chỉ API được cấu hình', async () => {
  const calls = [];
  const api = loadClient(async (url, options) => {
    calls.push({ url, authorization: options.headers.Authorization });
    return { ok: true, json: async () => ({ saved: [] }) };
  });
  const user = { getIdToken: async () => 'test-token' };
  await api.api.me(user);
  await assert.rejects(() => api.api.request('//unrelated.example', { user }), /Đường dẫn API/);
  assert.deepEqual(calls, [{ url: api.config.apiBaseUrl + '/api/me', authorization: 'Bearer test-token' }]);
  assert.notEqual(api.config.apiBaseUrl, 'https://unrelated.example');
});

test('URL ảnh hỗ trợ ảnh được nén và ảnh cũ', () => {
  const { safeUrl } = loadClient();
  assert.equal(safeUrl('data:image/jpeg;base64,YQ=='), 'data:image/jpeg;base64,YQ==');
  assert.equal(safeUrl('https://images.example/cover.jpg'), 'https://images.example/cover.jpg');
  assert.equal(safeUrl('../assets/images/og-cover.png'), '../assets/images/og-cover.png');
  assert.equal(safeUrl('//images.example/example.jpg'), '');
  assert.equal(safeUrl('data:image/svg+xml;base64,YQ=='), '');
});

test('mọi nhãn backend có nhãn tiếng Việt, vật liệu nguy hiểm vắng mặt trong danh mục tạo dự án', () => {
  const ai = loadClient();
  const backend = readFileSync(path.join(__dirname, '../../backend/detect.py'), 'utf8');
  const labels = backend.slice(backend.indexOf('CORE_LABELS_VI'), backend.indexOf('OTHER_LABEL ='));
  for (const match of labels.matchAll(/^    "([a-z_]+)": "/gm)) {
    assert.ok(Object.hasOwn(ai.MATERIAL_MAP, ai.normalizeMaterialKey(match[1])), match[1]);
  }
  const allowed = new Set(ai.MATERIALS.map(item => item.key));
  for (const key of Object.keys(ai.HAZARDOUS_MATERIALS)) assert.ok(!allowed.has(key), key);
});

test('các trang tĩnh tham chiếu tài nguyên nội bộ tồn tại', () => {
  const root = path.join(__dirname, '..');
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const file = path.join(entry.parentPath, entry.name);
    for (const [, url] of readFileSync(file, 'utf8').matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
      if (/^(?:[#?]|\/\/|[a-z][a-z\d+.-]*:)/i.test(url)) continue;
      const relative = decodeURI(url.split(/[?#]/)[0]);
      const target = relative.startsWith('/')
        ? path.join(root, relative)
        : path.resolve(path.dirname(file), relative);
      assert.ok(existsSync(target), `${path.relative(root, file)} → ${url}`);
    }
  }
});
