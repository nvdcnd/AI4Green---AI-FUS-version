const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'frontend/tests/browser',
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://127.0.0.1:5500',
    channel: process.env.AI4G_TEST_BROWSER || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'python frontend/tests/browser/serve.py',
    url: 'http://127.0.0.1:5500/lesson/',
  },
});
