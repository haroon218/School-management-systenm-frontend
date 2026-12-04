import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('demo login lands on the admin dashboard', async ({ page }) => {
  await loginDemo(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sana');
  await expect(page.getByText('Active students')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Key metrics' }).getByText('1,248')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Unpaid fees by age' })).toBeVisible();
});

test('the fee desk dashboard is the fees landing page', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await expect(page).toHaveURL(/\/fees$/);
  await expect(page.getByRole('heading', { name: 'Fee desk' })).toBeVisible();
  await expect(page.getByText('Collected today')).toBeVisible();
  await expect(page.getByText('Largest overdue balances')).toBeVisible();
});
