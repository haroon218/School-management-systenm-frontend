import { expect, test } from '@playwright/test';

/** The parents' app in demo mode: the home glance, fees with an invoice and a receipt, attendance by month. */
test('demo family: fees and attendance', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page).toHaveURL(/\/tabs\/home$/);
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();

  // Home: today's mark, what's owed, the latest notice.
  await expect(page.getByTestId('glance-fees')).toContainText('to pay');
  await expect(page.getByTestId('glance-fees')).toContainText('Overdue');
  await expect(page.getByTestId('glance-notice')).toContainText('Winter vacation');

  // Fees: last month is overdue.
  await page.getByRole('tab', { name: 'Fees' }).click();
  await expect(page.getByTestId('fee-balance')).toContainText('27,000');
  await expect(page.getByTestId('fee-overdue')).toContainText('12,000');
  await expect(page.getByTestId('invoice-INV-00131')).toContainText('Overdue');
  await expect(page.getByTestId('invoice-INV-00101')).toContainText('Paid');

  await page.getByTestId('invoice-INV-00131').click();
  await expect(page.getByText('Transport — Route 2, Model Town stop')).toBeVisible();
  await expect(page.getByTestId('invoice-balance')).toContainText('12,000');
  await page.locator('m-invoice-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-invoice-page')).toHaveCount(0);

  await page.getByTestId('receipt-RCT-00112').click();
  await expect(page.getByTestId('receipt-amount')).toContainText('3,000');
  await expect(page.getByTestId('paid-INV-00131')).toBeVisible();
  await page.locator('m-receipt-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-receipt-page')).toHaveCount(0);

  // Ayesha has paid ahead.
  await page.locator('m-child-switcher button:visible', { hasText: 'Ayesha' }).click();
  await expect(page.getByTestId('fee-credit')).toContainText('2,000');

  // Attendance from home: this month, then the month before.
  await page.getByRole('tab', { name: 'Home' }).click();
  await page.getByTestId('glance-attendance').click();
  const month = page.getByTestId('att-month');
  const now = await month.textContent();
  await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(month).not.toHaveText(now ?? '');
  await expect(page.getByTestId('att-pct')).toContainText('%');
});
