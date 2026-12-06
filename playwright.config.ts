import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests in demo mode (no backend): `npm run e2e`.
 * Starts `ng serve` on :4310 unless one is already running (set E2E_BASE_URL to reuse another server).
 * In cloud containers Chromium is preinstalled at /opt/pw-browsers (PLAYWRIGHT_BROWSERS_PATH); elsewhere run
 * `npx playwright install chromium` once.
 */
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4310';
/** The parents' mobile app (projects/mobile), tested on a phone-sized screen. */
const mobileURL = process.env['E2E_MOBILE_URL'] ?? 'http://localhost:4311';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  // Two dev servers share the machine during a full run; the longest flows need headroom.
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', testIgnore: 'mobile/**', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      testDir: './e2e/mobile',
      use: { ...devices['Pixel 7'], baseURL: mobileURL },
    },
  ],
  webServer: [
    ...(process.env['E2E_BASE_URL']
      ? []
      : [
          {
            command: 'npx ng serve school-management-saas --port 4310',
            url: baseURL,
            reuseExistingServer: true,
            timeout: 180_000,
          },
        ]),
    ...(process.env['E2E_MOBILE_URL']
      ? []
      : [
          {
            command: 'npx ng serve mobile --port 4311',
            url: mobileURL,
            reuseExistingServer: true,
            timeout: 180_000,
          },
        ]),
  ],
});
