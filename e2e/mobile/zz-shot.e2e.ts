import { type Page, test } from '@playwright/test';

const DIR = '/tmp/claude-0/s/905278887066/scratchpad';
const PAGES = (process.env['SHOT_PAGES'] ?? 'home').split(',');
const tab = (name: string) => (p: Page) => p.locator('ion-tab-button', { hasText: name }).click();
const home = (id: string) => async (p: Page) => {
  await tab('Home')(p);
  await p.getByTestId(id).click();
};
const link = (text: string) => async (p: Page) => {
  await tab('Home')(p);
  await p.locator('m-home-page a', { hasText: text }).first().click();
};
const STEPS: Record<string, (p: Page) => Promise<unknown>> = {
  home: tab('Home'),
  fees: tab('Fees'),
  invoice: async (p) => {
    await tab('Fees')(p);
    await p.getByTestId('invoice-INV-00131').click();
  },
  receipt: async (p) => {
    await tab('Fees')(p);
    await p.getByTestId('receipt-RCT-00112').click();
  },
  attendance: home('glance-attendance'),
  homework: home('glance-homework'),
  timetable: link('Timetable'),
  results: link('Results'),
  result: async (p) => {
    await link('Results')(p);
    await p.getByTestId('result-Mid-term').click();
  },
  materials: link('Materials'),
  messages: tab('Messages'),
  thread: async (p) => {
    await tab('Messages')(p);
    await p.getByTestId('thread-Reading at home').click();
  },
  notices: tab('Notices'),
  more: tab('More'),
  notifications: async (p) => {
    await tab('More')(p);
    await p.getByTestId('more-notifications').click();
  },
};

for (const scheme of ['light', 'dark'] as const) {
  test(`shots ${scheme}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/login');
    await page.waitForTimeout(800);
    if (PAGES.includes('login')) await page.screenshot({ path: `${DIR}/login-${scheme}.png` });
    await page.getByRole('button', { name: 'Explore the demo' }).click();
    await page.waitForTimeout(800);
    for (const p of PAGES.filter((x) => x !== 'login')) {
      await STEPS[p](page);
      await page.waitForTimeout(1400);
      await page.screenshot({ path: `${DIR}/${p}-${scheme}.png` });
      if (process.env['SHOT_FULL']) {
        await page
          .locator('.ion-page:not(.ion-page-hidden) ion-content')
          .last()
          .evaluate(async (el: HTMLElement & { scrollToBottom?: (d: number) => Promise<void> }) =>
            el.scrollToBottom?.(0),
          );
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${DIR}/${p}-${scheme}-bottom.png` });
      }
    }
  });
}
