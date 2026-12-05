import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Accounts' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('a bill from draft to paid, and other income', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Accounts');

  // Bank & cash: the built-in accounts with balances; add a bank account.
  await openTab(page, 'Bank & cash');
  await expect(page.getByRole('heading', { name: 'Bank & cash', level: 1 })).toBeVisible();
  await expect(page.getByTestId('money-1120')).toContainText('Meezan Bank');
  await page.getByRole('button', { name: 'Add account' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('HBL current');
  await drawer.getByRole('textbox', { name: 'Bank' }).fill('HBL');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Account added')).toBeVisible();
  await expect(page.getByTestId('money-1130')).toContainText('HBL current');

  // Vendors: a duplicate name is refused.
  await openTab(page, 'Vendors');
  await expect(page.getByRole('row', { name: /Fixit Builders/ })).toBeVisible();
  await page.getByRole('button', { name: 'New vendor' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('fixit builders');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('alert')).toContainText('already exists');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Green Gardens');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Vendor added')).toBeVisible();

  // A new bill sent for approval.
  await openTab(page, 'Bills');
  await expect(page.getByRole('heading', { name: 'Bills', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'New bill' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Vendor' }).selectOption({ label: 'Green Gardens' });
  await drawer.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Fix the highlighted lines');
  await drawer.getByRole('combobox', { name: 'Account, line 1' }).fill('5400');
  await page.getByRole('option', { name: /^5400 ·/ }).click();
  await drawer.getByRole('textbox', { name: 'Amount, line 1' }).fill('12,000');
  await drawer.getByRole('textbox', { name: 'Description, line 1' }).fill('Lawn upkeep');
  await expect(drawer.getByTestId('bill-total')).toContainText('12,000');
  await drawer.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page.getByText('Bill sent for approval')).toBeVisible();

  // Approve and pay half, then the rest.
  await page.getByRole('row', { name: /Green Gardens/ }).click();
  drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('bill-status')).toHaveText('Awaiting approval');
  await drawer.getByRole('button', { name: 'Approve and post' }).click();
  await expect(drawer.getByTestId('bill-status')).toHaveText('Unpaid');
  await drawer.getByRole('button', { name: 'Record payment' }).click();
  await drawer.getByRole('textbox', { name: 'Amount' }).fill('5000');
  await drawer.getByRole('button', { name: 'Save payment' }).click();
  await expect(drawer.getByTestId('bill-status')).toHaveText('Part paid');
  await expect(drawer.getByTestId('bill-due')).toContainText('7,000');
  await drawer.getByRole('button', { name: 'Record payment' }).click();
  await drawer.getByRole('button', { name: 'Save payment' }).click();
  await expect(drawer.getByTestId('bill-status')).toHaveText('Paid');
  await drawer.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('row', { name: /Green Gardens/ })).toContainText('Paid');

  // The postings show in the journals as expense entries.
  await openTab(page, 'Journals');
  await expect(page.getByRole('row', { name: /Bill BIL-.* Green Gardens/ })).toContainText(
    'Posted',
  );

  // Other income, posted and then voided.
  await openTab(page, 'Other income');
  await expect(page.getByRole('row', { name: /Hall hire/ })).toBeVisible();
  await page.getByRole('button', { name: 'Record income' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Amount' }).fill('3,500');
  await drawer.getByRole('textbox', { name: 'Received from' }).fill('Canteen rent');
  await drawer.getByRole('button', { name: 'Save and post' }).click();
  await expect(page.getByText(/INC-\d+ posted/)).toBeVisible();
  const row = page.getByRole('row', { name: /Canteen rent/ });
  await row.getByRole('button', { name: /^Void/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Void receipt' }).click();
  await expect(row).toContainText('Void');
});
