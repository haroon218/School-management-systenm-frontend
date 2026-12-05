import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Accounts' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('statements and a budget against actuals', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Accounts');

  // Reports: each tab loads; the balance sheet balances and the day book's debits equal credits.
  await openTab(page, 'Reports');
  await expect(page.getByRole('heading', { name: 'Financial reports', level: 1 })).toBeVisible();
  await expect(page.getByTestId('pl-net')).toContainText('Surplus');
  await page.getByRole('tab', { name: 'Balance sheet' }).click();
  await expect(page.getByTestId('bs-balanced')).toHaveText('Balanced');
  await page.getByRole('tab', { name: 'Cash flow' }).click();
  await expect(page.getByRole('table', { name: 'Cash flow' })).toContainText('Opening balance');
  await page.getByRole('tab', { name: 'Day book' }).click();
  const db = page.getByRole('table', { name: 'Day book' });
  await expect(db).toBeVisible();
  const dr = await page.getByTestId('db-dr').textContent();
  await expect(db.locator('tfoot td').last()).toHaveText(dr!.trim());

  // Budgets: a duplicate name is refused; the seeded budget shows variance.
  await openTab(page, 'Budgets');
  await page.getByRole('button', { name: 'New budget' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Annual running costs');
  await drawer.getByRole('combobox', { name: 'Account, line 1' }).fill('5200');
  await page.getByRole('option', { name: /^5200 ·/ }).click();
  await drawer.getByRole('textbox', { name: 'Amount, line 1' }).fill('1,000');
  await expect(drawer.getByTestId('budget-total')).toContainText('1,000');
  await drawer.getByRole('button', { name: 'Save budget' }).click();
  await expect(drawer.getByRole('alert')).toContainText('already exists');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Utilities plan');
  await drawer.getByRole('button', { name: 'Save budget' }).click();
  await expect(page.getByText('Budget created')).toBeVisible();
  await expect(page.getByTestId('budget-Utilities plan')).toContainText('1 account');

  await page.getByTestId('budget-Annual running costs').click();
  await expect(page.getByRole('heading', { name: 'Annual running costs', level: 1 })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Budget variance' })).toContainText('Salaries');
  await expect(page.getByTestId('summary-expenses')).toContainText('planned to date');
});

test('reconcile the bank account against a statement', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Accounts');

  // Tick a few lines, set the statement to their cleared balance, complete.
  await openTab(page, 'Reconcile');
  await expect(page.getByText('No reconciliations yet')).toBeVisible();
  await page.getByRole('button', { name: 'Reconcile' }).click();
  let drawer = page.getByRole('dialog');
  await drawer
    .getByRole('combobox', { name: 'Account' })
    .selectOption({ label: '1120 · Bank accounts' });
  const d = new Date();
  const today = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  await drawer.getByRole('textbox', { name: 'Statement date' }).fill(today);
  await drawer.getByRole('textbox', { name: 'Statement date' }).press('Enter');
  await drawer.getByRole('textbox', { name: 'Statement closing balance' }).fill('1');
  await drawer.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: '1120 · Bank accounts', level: 1 })).toBeVisible();
  const complete = page.getByRole('button', { name: 'Complete' });
  await expect(complete).toBeDisabled();

  const boxes = page.getByRole('checkbox', { name: /^Cleared:/ });
  expect(await boxes.count()).toBeGreaterThan(3);
  for (let i = 0; i < 3; i++) {
    await boxes.nth(i).check();
    await expect(boxes.nth(i)).toBeChecked();
  }
  await expect(page.getByTestId('ticked')).toContainText('3 of');
  const cleared = (await page.getByTestId('cleared-balance').textContent())!.replace(
    /[^\d.-]/g,
    '',
  );
  await page.getByRole('button', { name: 'Edit statement' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Statement closing balance' }).fill(cleared);
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Statement updated')).toBeVisible();
  await expect(page.getByText('Balanced. Complete to lock these lines.')).toBeVisible();
  await complete.click();
  await expect(page.getByText('Reconciliation completed')).toBeVisible();
  await expect(boxes.first()).toBeDisabled();

  await openTab(page, 'Reconcile');
  await expect(page.getByRole('link', { name: /1120 · Bank accounts/ })).toContainText(
    'Reconciled',
  );
});
