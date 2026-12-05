import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

const openTab = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('navigation', { name: 'Leave' }).getByRole('link', { name, exact: true }).click();

/** dd/mm/yyyy for the first Monday of March next year, plus n days. */
function marchDay(n: number): { text: string; year: number } {
  const year = new Date().getFullYear() + 1;
  const d = new Date(Date.UTC(year, 2, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return { text: `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${year}`, year };
}

test('apply for leave, then cancel it', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Leave');
  await expect(page.getByRole('heading', { name: 'Leave', level: 1 })).toBeVisible();

  const from = marchDay(0);
  await page.getByRole('combobox', { name: 'Year', exact: true }).selectOption(String(from.year));
  const balances = page.getByRole('region', { name: 'Balances' });
  await expect(balances).toContainText('Sick leave');
  await expect(balances).toContainText('8 of 8 left');
  await expect(page.getByText('No leave requests')).toBeVisible();

  await page.getByRole('button', { name: 'Apply for leave' }).first().click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Leave type' }).selectOption({ label: 'Sick leave' });
  await expect(drawer.getByText('8 days left')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'From' }).fill(from.text);
  await drawer.getByRole('textbox', { name: 'From' }).press('Enter');
  // Picking "From" moves "To" along; wait for that before typing the end date.
  const fromBox = drawer.getByRole('textbox', { name: 'From' });
  await expect(fromBox).toHaveValue(/^[A-Z][a-z]+ \d/); // formatted once committed
  await expect(drawer.getByRole('textbox', { name: 'To' })).toHaveValue(await fromBox.inputValue());
  await drawer.getByRole('textbox', { name: 'To' }).fill(marchDay(1).text);
  await drawer.getByRole('textbox', { name: 'To' }).press('Enter');
  await drawer.getByRole('textbox', { name: 'Reason' }).fill('Dental surgery');
  await drawer.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('Leave requested')).toBeVisible();

  const row = page.getByRole('row').filter({ hasText: 'Dental surgery' });
  await expect(row).toContainText('Pending');
  await expect(row).toContainText('2 days');
  await expect(balances).toContainText('6 of 8 left');

  // Overlapping dates are refused with a friendly message.
  await page.getByRole('button', { name: 'Apply for leave' }).first().click();
  await drawer
    .getByRole('combobox', { name: 'Leave type' })
    .selectOption({ label: 'Casual leave' });
  await drawer.getByRole('textbox', { name: 'From' }).fill(marchDay(1).text);
  await drawer.getByRole('textbox', { name: 'From' }).press('Enter');
  await drawer.getByRole('button', { name: 'Submit request' }).click();
  await expect(drawer.getByRole('alert')).toContainText('overlap');
  await drawer.getByRole('button', { name: 'Cancel' }).click();

  await row.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel leave' }).click();
  await expect(page.getByText('Leave cancelled')).toBeVisible();
  await expect(row).toContainText('Cancelled');
  await expect(balances).toContainText('8 of 8 left');
});

test('approve and reject staff leave, manage types', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Leave');
  await openTab(page, 'Requests');
  await expect(page.getByRole('heading', { name: 'Leave requests', level: 1 })).toBeVisible();

  const fatima = page.getByRole('row').filter({ hasText: 'Fatima Noor' });
  await fatima.getByRole('button', { name: 'Approve Fatima Noor' }).click();
  let drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('Fever, doctor advised rest');
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Leave approved')).toBeVisible();
  await expect(fatima).toHaveCount(0);

  await page
    .getByRole('row')
    .filter({ hasText: 'Usman Tariq' })
    .getByRole('button', { name: 'Reject Usman Tariq' })
    .click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Note to the employee' }).fill('Inspection week');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('Leave rejected')).toBeVisible();

  await page.getByRole('combobox', { name: 'Status' }).selectOption('approved');
  await expect(page.getByRole('row').filter({ hasText: 'Fatima Noor' })).toContainText('Approved');

  await openTab(page, 'Leave types');
  await page.getByRole('button', { name: 'Add leave type' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Study leave');
  await drawer.getByRole('textbox', { name: 'Code' }).fill('ST');
  await drawer.getByRole('spinbutton', { name: 'Days per year' }).fill('2.5');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Leave type added')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Study leave' })).toContainText('2.5 days');

  await openTab(page, 'Balances');
  await page.getByRole('combobox', { name: 'Staff member' }).fill('Fatima');
  await page.getByRole('option', { name: /Fatima Noor/ }).click();
  const sick = page.getByRole('row').filter({ hasText: 'Sick leave' });
  await expect(sick).toBeVisible();
  await sick.getByRole('button', { name: 'Adjust Sick leave' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('spinbutton', { name: 'Allocated' }).fill('12');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Balance updated')).toBeVisible();
  await expect(sick.getByRole('cell').nth(1)).toHaveText('12');
});
