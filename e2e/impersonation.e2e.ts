import { expect, test } from '@playwright/test';

test('support "view as": one-time link, read-only tab with a banner, history', async ({
  page,
  context,
}) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /platform console/ }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Schools' })
    .click();
  await page.getByRole('link', { name: 'Greenfield Grammar School' }).click();
  await expect(page.getByTestId('support-sessions')).toContainText('Rehan Q.');

  await page.getByRole('button', { name: 'View as…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('label').filter({ hasText: 'Sana Malik' })).toContainText('Owner');
  const create = dialog.getByRole('button', { name: 'Create link' });
  await expect(create).toBeDisabled(); // a reason is required
  await dialog.getByLabel('Reason').fill('Ticket 5120: timetable clash');
  await dialog.getByRole('radio', { name: '15 min' }).click();
  await create.click();
  await expect(dialog.getByTestId('impersonate-ready')).toContainText('read-only for 15 minutes');

  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    dialog.getByRole('link', { name: 'Open school view' }).click(),
  ]);
  // The console records the session.
  await expect(page.getByTestId('support-sessions')).toContainText('Ticket 5120: timetable clash');

  // The new tab is the school, read-only, with the code wiped from the URL.
  const banner = tab.getByTestId('impersonation-banner');
  await expect(banner).toContainText(
    'Pat Platform is viewing Greenfield Grammar School as Sana Malik',
  );
  await expect(banner).toContainText('15 min left');
  expect(new URL(tab.url()).hash).toBe('');
  await expect(tab.getByTestId('platform-notice-ann-1').getByRole('button')).toHaveCount(0);
  await banner.getByRole('button', { name: 'End session' }).click();
  await expect(tab.getByRole('heading', { name: 'Support view ended' })).toBeVisible();
});

test('a used or broken support link explains itself', async ({ page }) => {
  await page.goto('/impersonate');
  await expect(page.getByRole('heading', { name: "This link can't be used" })).toBeVisible();
});
