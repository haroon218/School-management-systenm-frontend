import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('set a teacher’s limits, then generate a section’s week', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Timetable');
  const nav = page.getByRole('navigation', { name: 'Timetable' });
  await nav.getByRole('link', { name: 'Teacher limits' }).click();

  const list = page.getByTestId('teacher-limits');
  const imran = list.locator('li').filter({ hasText: 'Imran Ali' });
  await expect(imran).toContainText('Part-time: leaves early on Fridays');
  await expect(imran.getByText('2 unavailable')).toBeVisible();

  await imran.getByRole('button', { name: 'Edit limits for Imran Ali' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('unavailable-grid')).toBeVisible();
  await drawer.getByRole('button', { name: 'One fewer' }).click();
  await expect(drawer.getByText(/Already over on/)).toBeVisible();
  await drawer.getByRole('button', { name: /^Monday Period 1 .*: available$/ }).click();
  await drawer.getByLabel('Note').fill('Mornings off on Monday');
  await drawer.getByRole('button', { name: 'Save limits' }).click();
  await expect(page.getByText('Limits saved for Imran Ali')).toBeVisible();
  await expect(imran.getByText('3 unavailable')).toBeVisible();
  await page.getByRole('tab', { name: /Over limit/ }).click();
  await expect(list.locator('li')).toHaveCount(1);

  await nav.getByRole('link', { name: 'Sections' }).click();
  await page.getByLabel('Section').selectOption({ label: 'Class 1 · A' });
  await page.getByRole('button', { name: /Edit timetable|Build timetable/ }).click();
  await page.getByRole('button', { name: 'Generate' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('generate-modes').getByText('Start over').click();
  await dialog.getByRole('button', { name: 'Generate draft' }).click();

  const report = page.getByTestId('generate-report');
  await expect(report).toContainText(/placed/i);
  await expect(page.getByText(/^Draft v\d/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled();
  await report.getByRole('button', { name: 'Dismiss' }).click();
  await expect(report).toBeHidden();
});
