import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('salary register, setting and revising a salary', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await expect(page.getByRole('heading', { name: 'Salaries', level: 1 })).toBeVisible();
  await expect(page.getByRole('row', { name: /Sana Malik/ })).toContainText('Senior staff');

  await page.getByRole('switch', { name: 'Without a salary only' }).click();
  await expect(page.getByRole('row', { name: /Ayesha Khan/ })).toHaveCount(0);
  await page.getByRole('row', { name: /Sadia Parveen/ }).click();
  await expect(page.getByRole('heading', { name: 'Sadia Parveen', level: 1 })).toBeVisible();
  await expect(page.getByText('No revisions yet')).toBeVisible();

  // First salary: Standard structure, basic 60,000 → +45 % HRA, +10 % medical, +3,000 conveyance, −370 EOBI.
  await page.getByRole('button', { name: 'Set salary' }).click();
  let drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Enter the basic salary')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Basic salary' }).fill('60000');
  await expect(drawer.getByTestId('net')).toContainText('95,630');
  await drawer.getByRole('textbox', { name: 'Reason' }).fill('Joining salary');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Salary saved')).toBeVisible();
  await expect(page.getByRole('listitem', { name: /^From / })).toContainText('Current');
  await expect(page.getByText('95,630 net')).toBeVisible();

  // An increment from next month shows as upcoming; deleting it reopens the first one.
  await page.getByRole('button', { name: 'Revise salary' }).click();
  drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('textbox', { name: 'Basic salary' })).toHaveValue('60000');
  await drawer.getByRole('textbox', { name: 'Basic salary' }).fill('66000');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Salary saved')).toBeVisible();
  await expect(page.getByRole('listitem', { name: /^From / })).toContainText('Upcoming');
  await expect(page.getByRole('listitem', { name: / – / })).toContainText('Current');
  await page.getByRole('button', { name: /^Delete revision from/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Revision deleted')).toBeVisible();
  await expect(page.getByRole('listitem', { name: /^From / })).toHaveCount(1);
  await expect(page.getByRole('listitem', { name: /^From / })).toContainText('Current');
});

test('salary components and structures', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Components' }).click();
  await expect(page.getByRole('row', { name: /House rent allowance/ })).toContainText(
    '45% of basic',
  );

  await page.getByRole('button', { name: 'Add component' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Teaching allowance');
  await drawer.getByRole('textbox', { name: 'Code' }).fill('TA');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Component added')).toBeVisible();
  await expect(page.getByRole('row', { name: /Teaching allowance/ })).toContainText('Fixed amount');

  // A component used by structures can't change its calculation.
  await page.getByRole('button', { name: 'Edit Medical allowance' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Calculation' }).selectOption('fixed');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Structures use this component');
  await drawer.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('link', { name: 'Structures' }).click();
  await page.getByRole('button', { name: 'Add structure' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Teaching staff');
  await drawer.getByRole('checkbox', { name: 'Include Teaching allowance' }).check();
  await drawer.getByRole('textbox', { name: 'Default amount for Teaching allowance' }).fill('5000');
  await drawer.getByRole('checkbox', { name: 'Include House rent allowance' }).check();
  await drawer.getByRole('textbox', { name: 'Rate % for House rent allowance' }).fill('50');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Structure added')).toBeVisible();
  const card = page.locator('ui-card', { hasText: 'Teaching staff' });
  await expect(card).toContainText('50% of basic');
  await expect(card).toContainText('5,000');
  await expect(card).toContainText('0 staff members today');
});
