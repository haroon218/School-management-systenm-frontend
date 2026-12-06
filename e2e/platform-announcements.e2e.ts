import { expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

test('platform announcements: compose with a preview, post, edit and archive', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /platform console/ }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Announcements' })
    .click();
  await expect(page.getByRole('heading', { name: 'Announcements', level: 1 })).toBeVisible();
  const list = page.getByTestId('announcements');
  await expect(list).toContainText('Scheduled maintenance on Sunday night');
  await expect(list).toContainText('New report cards with weighted terms');

  // Compose a critical one: the preview follows the form and has no close button.
  await page.getByRole('button', { name: 'New announcement' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Fees module degraded');
  await dialog.getByLabel('Message').fill('Receipts may take a few minutes to appear.');
  await dialog.locator('label').filter({ hasText: 'Critical' }).click();
  await dialog.locator('label').filter({ hasText: 'School admins' }).click();
  await expect(dialog.getByTestId('ann-preview')).toContainText('Fees module degraded');
  await dialog.getByRole('button', { name: 'Post now' }).click();
  await expect(page.getByText('Announcement posted to every school.')).toBeVisible();
  const posted = list.locator('li').filter({ hasText: 'Fees module degraded' });
  await expect(posted).toContainText('Live');
  await expect(posted).toContainText('Critical');
  await expect(posted).toContainText('School admins');

  // Edit, then archive: it moves to Past.
  await posted.getByRole('button', { name: /^Edit/ }).click();
  await dialog.getByLabel('Title').fill('Fees module recovered');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(list).toContainText('Fees module recovered');
  await list
    .locator('li')
    .filter({ hasText: 'Fees module recovered' })
    .getByRole('button', { name: /^Archive/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Announcement archived.')).toBeVisible();
  await expect(list).not.toContainText('Fees module recovered');
  await page.getByRole('tab', { name: /Past/ }).click();
  await expect(list).toContainText('Fees module recovered');
});

test('school staff see platform announcements and dismiss them', async ({ page }) => {
  await loginDemo(page);
  const notice = page.getByTestId('platform-notice-ann-1');
  await expect(notice).toContainText('Scheduled maintenance on Sunday night');
  await notice.getByRole('button', { name: /^Dismiss/ }).click();
  await expect(notice).toHaveCount(0);
});
