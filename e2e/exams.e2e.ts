import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('enter marks for a section, submit and approve them', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Exams & Results');
  await expect(page.getByRole('heading', { name: 'Exams', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: /First Term 2026/ }).click();
  await expect(page.getByRole('heading', { name: 'First Term 2026', level: 1 })).toBeVisible();

  await page.getByRole('tab', { name: /Mark sheets/ }).click();
  await page.getByRole('link', { name: /^Mathematics, Class 5 · A: Draft, 0 of/ }).click();
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();

  const cells = page.getByRole('textbox', { name: /^Marks for / });
  await cells.first().waitFor();
  const n = await cells.count();
  await cells.nth(0).fill('120');
  await expect(page.getByText(/0 to 100/).first()).toBeVisible();
  await cells.nth(0).fill('88.5');
  await cells.nth(1).fill('A'); // absent
  for (let i = 2; i < n; i++) await cells.nth(i).fill(String(40 + i));

  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Approve' });
  if (
    await confirm.waitFor({ timeout: 2000 }).then(
      () => true,
      () => false,
    )
  )
    await confirm.click();
  await expect(page.getByText(/Approved by/)).toBeVisible();
  await expect(cells.first()).toBeDisabled();
});
