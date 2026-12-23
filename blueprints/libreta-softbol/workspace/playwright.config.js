import { defineConfig } from '@playwright/test';

const enCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.js',
  testIgnore: ['**/blueprints/**', '**/referencia/**'],
  forbidOnly: true,
  retries: 0,
  workers: 2,
  timeout: 45000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    // En esta PC se usa el Edge instalado; en CI, el Chromium de Playwright.
    channel: enCI ? undefined : 'msedge',
    viewport: { width: 390, height: 844 },
    locale: 'es-DO',
    timezoneId: 'America/Santo_Domingo',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'npm run build:e2e && npm run preview:e2e',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
