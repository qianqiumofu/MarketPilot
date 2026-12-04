const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/browser', workers: 1, timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:8765', browserName: 'chromium',
    launchOptions: process.env.MARKETPILOT_BROWSER_CHANNEL ? {channel: process.env.MARKETPILOT_BROWSER_CHANNEL} : {},
    screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  outputDir: 'artifacts/browser-results',
  webServer: {
    command: (process.env.MARKETPILOT_PYTHON || (process.platform === 'win32' ? 'py' : 'python')) + ' scripts/e2e_server.py',
    url: 'http://127.0.0.1:8765/health', reuseExistingServer: false, timeout: 30000,
  },
});
