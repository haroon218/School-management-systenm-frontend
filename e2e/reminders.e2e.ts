import { expect, test } from '@playwright/test';
import { loginDemo, openFeesTab, openSection } from './helpers';

test('send overdue fee reminders from the defaulters list', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await openFeesTab(page, 'Defaulters');
  await expect(page.getByRole('heading', { name: 'Defaulters', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Send reminders' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Reaches the guardians of/)).toBeVisible();
  await dialog.getByRole('radio', { name: /Fees falling due soon/ }).check();
  await dialog.getByRole('spinbutton', { name: 'Due within (days)' }).fill('60');
  await dialog.getByRole('radio', { name: /Overdue fees/ }).check();
  await expect(dialog.getByText(/Reaches the guardians of/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Send reminders' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Reminders sent for \d+ students?/)).toBeVisible();
});
