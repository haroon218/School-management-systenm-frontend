import { expect, test } from '@playwright/test';
import { loginDemo, openFeesTab, openSection } from './helpers';

test('collect a payment and print its receipt', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await openFeesTab(page, 'Collect');
  await expect(page.getByRole('heading', { name: 'Collect fees' })).toBeVisible();

  // Find a student; their open invoices load and the amount follows the selection.
  await page.locator('#col-student input, input#col-student').first().fill('Qureshi');
  await page.getByRole('listbox').getByRole('option').first().click();
  const amount = page.locator('#col-amount');
  await expect(amount).not.toHaveValue('');
  await expect(page.getByRole('table', { name: 'Open invoices' })).toBeVisible();

  // Cheque needs a reference.
  await page.locator('#col-mode').selectOption('cheque');
  await amount.fill('3000');
  await page.getByRole('button', { name: /^Collect/ }).click();
  await expect(page.getByText(/so it can be traced/)).toBeVisible();
  await page.locator('#col-ref').fill('CHQ 778899 MCB');
  await amount.press('Enter');

  const done = page.getByRole('status').filter({ hasText: 'received' });
  await expect(done).toContainText('Rs 3,000 received');
  const receiptNo = (await done.innerText()).match(/RCT-\d+/)![0];

  await page.getByRole('link', { name: 'Print receipt' }).click();
  await expect(page.getByRole('heading', { name: `Receipt ${receiptNo}` })).toBeVisible();
  await expect(page.getByText('Total received')).toBeVisible();
  await expect(page.getByText('Cheque · CHQ 778899 MCB')).toBeVisible();

  // The payments log lists it first.
  await page.getByRole('link', { name: 'Payments', exact: true }).first().click();
  await expect(page.locator('tbody tr').first()).toContainText(receiptNo);
});

test('reverse a payment from the payments log', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await openFeesTab(page, 'Payments');
  // Wait for a real receipt row: while the list loads the rows are skeletons with no click handler.
  await page.locator('tbody tr', { hasText: 'RCT-' }).first().click();
  await page.getByRole('button', { name: 'Reverse' }).click();
  await page.getByLabel(/Why reverse/).fill('Cheque bounced');
  await page.getByRole('button', { name: 'Reverse payment' }).click();
  await expect(page.getByRole('dialog').getByText('Reversed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.locator('tbody tr').first()).toContainText('Reversed');
});
