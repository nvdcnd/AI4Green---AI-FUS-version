const { test, expect } = require('@playwright/test');
const path = require('node:path');

const cors = {
  'access-control-allow-origin': 'http://127.0.0.1:5500',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, ngrok-skip-browser-warning',
};

const image = {
  name: 'bai-lam.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWSUAAAAASUVORK5CYII=', 'base64'),
};

test('giáo án và phiếu đã chỉnh sửa mở lại được, ảnh bài làm chỉ dùng cho lần chấm hiện tại', async ({ page }) => {
  const gradeRequests = [];
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript({ path: path.join(__dirname, 'firebase-stub.js') });
  await page.addInitScript({ path: require.resolve('dompurify/dist/purify.min.js') });
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('http://localhost:8000/**', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const endpoint = new URL(request.url()).pathname;
    const result = {
      '/api/me': { displayName: 'Giáo viên thử nghiệm' },
      '/api/ai/lesson': { title: 'Bìa cứng', html: '<p>Giáo án mẫu</p>' },
      '/api/ai/worksheet': { student: '<p>Phiếu mẫu</p>', teacher: '<p>Đáp án mẫu</p>' },
      '/api/ai/grade': { feedback: '<p>Bài làm rõ ràng.</p>' },
      '/api/rewards/lesson': { granted: false },
    };
    if (endpoint === '/api/ai/grade') gradeRequests.push(request.postDataJSON());
    return route.fulfill({ headers: cors, status: result[endpoint] ? 200 : 503, json: result[endpoint] || {} });
  });

  await page.goto('/lesson/');
  await page.locator('#subject').fill('Khoa học');
  await page.locator('#classNo').fill('8');
  await page.locator('#step-1').getByRole('button', { name: 'Tiếp Theo' }).click();
  await page.locator('#materials').fill('Bìa cứng đã làm sạch');
  await page.locator('#hiddenYoloInput').setInputFiles(image);
  await expect(page.locator('#statusStep2')).toContainText('nhập vật liệu thủ công');
  await expect(page.locator('#materials')).toHaveValue('Bìa cứng đã làm sạch');

  await page.locator('#step-2').getByRole('button', { name: 'Tiếp Theo' }).click();
  await page.locator('#generateLessonBtn').click();
  await expect(page.locator('#lessonContent')).toHaveText('Giáo án mẫu');
  await page.locator('#editLessonBtn').click();
  await page.locator('#lessonContent').fill('Giáo án đã chỉnh sửa');
  await page.locator('#editLessonBtn').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('ai4g-test-documents'))).toContain('Giáo án đã chỉnh sửa');

  await page.locator('.optional-features').getByRole('button', { name: 'Tạo Phiếu BT', exact: true }).click();
  await page.locator('#generateWorksheetBtn').click();
  await expect(page.locator('#worksheetDisplay')).toHaveText('Phiếu mẫu');
  await page.locator('#editWorksheetBtn').click();
  await page.locator('#worksheetDisplay').fill('Câu hỏi đã chỉnh sửa');
  await page.locator('#editWorksheetBtn').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('ai4g-test-documents'))).toContain('Câu hỏi đã chỉnh sửa');

  await page.reload();
  await page.locator('#openLibraryBtn').click();
  await page.locator('#historyList').getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.locator('#worksheetDisplay')).toHaveText('Câu hỏi đã chỉnh sửa');
  await expect(page.locator('#lessonContent')).toHaveText('Giáo án đã chỉnh sửa');

  await page.locator('.optional-features').getByRole('button', { name: 'Chấm Bài AI', exact: true }).click();
  await page.locator('#assessmentInput').setInputFiles(image);
  await expect(page.locator('#studentWorkPreview')).toBeVisible();
  await expect(page.locator('#gradeBtn')).toBeDisabled();
  await page.locator('#photoAnonymized').check();
  await page.locator('#gradeBtn').click();
  await expect(page.locator('#gradingContent')).toContainText('Bài làm rõ ràng.');
  await expect(page.locator('#studentWorkPreview')).toBeHidden();
  await expect(page.locator('#gradeBtn')).toBeDisabled();
  const documents = await page.evaluate(() => JSON.parse(sessionStorage.getItem('ai4g-test-documents')));
  const grades = Object.entries(documents).filter(([name]) => name.includes('/grades/'));
  expect(grades).toHaveLength(1);
  expect(grades[0][1]).not.toHaveProperty('imageUrl');
  expect(gradeRequests).toHaveLength(1);
  expect(gradeRequests[0]).toMatchObject({ anonymized: true, context: 'Câu hỏi đã chỉnh sửa' });
  expect(pageErrors).toEqual([]);
});
