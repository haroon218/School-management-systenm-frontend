import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Accounts' })
    .getByRole('link', { name, exact: true })
    .click();
}

async function pickAccount(page: Page, line: number, code: string): Promise<void> {
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: `Account, line ${line}` }).fill(code);
  await page.getByRole('option', { name: new RegExp(`^${code} ·`) }).click();
}

test('chart of accounts and a voucher from draft to reversal', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Accounts');
  await expect(page.getByRole('heading', { name: 'Chart of accounts', level: 1 })).toBeVisible();
  await expect(page.locator('tr[data-code="1110"]')).toContainText('Cash in hand');

  // A new account under Cash and bank.
  await page.getByRole('button', { name: 'New account' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Under' }).selectOption('ac-1100');
  await expect(drawer.getByText('Type: Asset')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Code' }).fill('1110');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Petty cash');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('alert')).toContainText('already uses this code');
  await drawer.getByRole('textbox', { name: 'Code' }).fill('1130');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Account added')).toBeVisible();
  await expect(page.locator('tr[data-code="1130"]')).toContainText('Petty cash');

  // Draft a voucher: the totals must balance.
  await openTab(page, 'Journals');
  await expect(page.getByRole('heading', { name: 'Journals', level: 1 })).toBeVisible();
  await expect(page.getByRole('row', { name: /Stationery for exams/ })).toContainText(
    'Awaiting approval',
  );
  await page.getByRole('button', { name: 'New voucher' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Narration' }).fill('Petty cash float');
  await pickAccount(page, 1, '1130');
  await drawer.getByRole('textbox', { name: 'Debit, line 1' }).fill('5,000');
  await pickAccount(page, 2, '1120');
  await drawer.getByRole('textbox', { name: 'Credit, line 2' }).fill('4000');
  await expect(drawer.getByTestId('totals')).toContainText('1,000');
  await drawer.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Debits and credits must be equal');
  await drawer.getByRole('button', { name: 'Balance last line' }).click();
  await expect(drawer.getByRole('textbox', { name: 'Credit, line 2' })).toHaveValue('5000');
  await expect(drawer.getByTestId('totals')).toContainText('Balanced');
  await drawer.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Voucher sent for approval')).toBeVisible();

  // Approve and post, then reverse it.
  await page.getByRole('row', { name: /Petty cash float/ }).click();
  drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('journal-status')).toHaveText('Awaiting approval');
  await drawer.getByRole('button', { name: 'Approve and post' }).click();
  await expect(page.getByText('Voucher posted')).toBeVisible();
  await expect(drawer.getByTestId('journal-status')).toHaveText('Posted');
  await expect(drawer.getByRole('heading', { name: /^VCH-\d{5}$/ })).toBeVisible();
  await drawer.getByRole('button', { name: 'Reverse' }).click();
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Reverse this voucher?' })
    .getByRole('button', { name: 'Reverse' })
    .click();
  await expect(page.getByText('Voucher reversed')).toBeVisible();
  await expect(drawer.getByTestId('journal-status')).toHaveText('Reversed');
  await expect(drawer.getByText('Reversed by')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('row', { name: /Reversal of VCH-/ })).toContainText('Posted');

  // Reject a pending voucher with a reason.
  await page.getByRole('row', { name: /Stationery for exams/ }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await drawer.getByRole('textbox', { name: 'Why is it rejected?' }).fill('Attach the bill');
  await drawer.getByRole('button', { name: 'Reject voucher' }).click();
  await expect(page.getByText('Voucher rejected')).toBeVisible();
  await expect(drawer.getByText('Attach the bill')).toBeVisible();
});

test('ledger, trial balance and fiscal years', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Accounts');
  await page
    .locator('tr[data-code="1120"]')
    .getByRole('button', { name: /· Bank accounts$/ })
    .click();
  await expect(page.getByRole('heading', { name: 'General ledger', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '1120 · Bank accounts' })).toBeVisible();
  await expect(page.getByTestId('closing')).toContainText('Dr');

  await openTab(page, 'Trial balance');
  await expect(page.getByTestId('balanced')).toHaveText('Balanced');
  const dr = await page.getByTestId('total-dr').textContent();
  await expect(page.getByTestId('total-cr')).toHaveText(dr!);

  await openTab(page, 'Fiscal years');
  const cards = page.locator('[data-testid^="fy-"]');
  await expect(cards).toHaveCount(2);
  const previous = cards.nth(1);
  await expect(previous).toContainText('Open');
  await previous.getByRole('button', { name: 'Close year' }).click();
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Close FY' })
    .getByRole('button', { name: 'Close year' })
    .click();
  await expect(page.getByText(/FY .* closed/)).toBeVisible();
  await expect(previous).toContainText('Closed');
  await expect(previous.getByRole('button', { name: 'Close year' })).toHaveCount(0);

  // Lock the first month of the current year (when it's already over).
  const current = cards.nth(0);
  await current.getByRole('button', { name: 'Lock months' }).click();
  const drawer = page.getByRole('dialog');
  const first = drawer.getByRole('combobox', { name: 'Locked through' }).locator('option').nth(1);
  const firstEnd = (await first.getAttribute('value'))!;
  if (firstEnd < new Date().toISOString().slice(0, 10)) {
    await drawer.getByRole('combobox', { name: 'Locked through' }).selectOption(firstEnd);
    await drawer.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Locks saved')).toBeVisible();
    await expect(current).toContainText('locked through');
  } else {
    await drawer.getByRole('button', { name: 'Cancel' }).click();
  }

  await openTab(page, 'Journals');
  await page.getByRole('combobox', { name: 'Source' }).selectOption('closing');
  await expect(page.getByRole('row', { name: /Closing FY/ })).toBeVisible();
});
