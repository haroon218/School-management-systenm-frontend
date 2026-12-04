import { expect, test } from '@playwright/test';
import { loginDemo, openFeesTab, openSection } from './helpers';

test('open an invoice and print its challan', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await openFeesTab(page, 'Invoices');
  await page.locator('tbody tr').first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Balance')).toBeVisible();
  await drawer.getByRole('link', { name: 'Print challan' }).click();
  await expect(page.getByRole('heading', { name: /^Challan INV-/ })).toBeVisible();
  await expect(page.locator('article')).toHaveCount(3);
});

test('defaulters lead to a statement', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await openFeesTab(page, 'Defaulters');
  await expect(page.getByText(/students? owes? overdue fees/)).toBeVisible();
  await page.locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/fees\/ledger\//);
  await expect(page.getByText('Balance due')).toBeVisible();
  await expect(page.getByRole('table', { name: /Statement entries/ })).toBeVisible();
});
