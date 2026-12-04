import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests in demo mode (no backend): `npm run e2e`.
 * Starts `ng serve` on :4310 unless one is already running (set E2E_BASE_URL to reuse another server).
 * In cloud containers Chromium is preinstalled at /opt/pw-browsers (PLAYWRIGHT_BROWSERS_PATH); elsewhere run
 * `npx playwright install chromium` once.
 */
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4310';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: 'npx ng serve --port 4310',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
