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

test('payroll run: compute, approve, pay, lock; my payslips', async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Runs' }).click();
  await expect(page.getByRole('heading', { name: 'Payroll runs', level: 1 })).toBeVisible();

  // Last month is already paid, so starting it again is refused.
  await page.getByRole('button', { name: 'New run' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(drawer.getByRole('alert')).toContainText('already a payroll run');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByText('Payroll computed')).toBeVisible();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');
  await expect(page.getByText('2 staff members have no salary')).toBeVisible();

  await page.getByRole('row', { name: /Usman Tariq/ }).click();
  const slip = page.getByRole('dialog');
  await expect(slip.getByText('Unpaid leave 2 days')).toBeVisible();
  await expect(slip.getByRole('region', { name: 'Deductions' })).toContainText(
    'Unpaid leave (2 days)',
  );
  await slip.getByRole('button', { name: 'Download PDF' }).click();
  await expect(page.getByText('PDF downloads aren’t set up')).toBeVisible();
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();

  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Approved');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Bank file' }).click();
  expect((await download).suggestedFilename()).toBe(`salaries-main-campus-${thisMonth}.csv`);

  await page.getByRole('button', { name: 'Mark paid' }).click();
  const pay = page.getByRole('dialog');
  await pay.getByRole('textbox', { name: 'Reference' }).fill('HBL batch 77');
  await pay.getByRole('button', { name: 'Mark paid' }).click();
  await expect(page.getByText('Run marked paid')).toBeVisible();
  await expect(page.getByTestId('run-status')).toHaveText('Paid');
  await expect(page.getByText(/HBL batch 77/)).toBeVisible();
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Locked');

  await page.getByRole('link', { name: 'My payslips' }).click();
  await expect(page.getByRole('row')).toHaveCount(4); // header + three months
  await page.getByRole('row').nth(1).click();
  await expect(page.getByRole('dialog').getByTestId('net-pay')).toBeVisible();
});

test('payment details on a salary page', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('row', { name: /Sana Malik/ }).click();
  await expect(page.getByTestId('pay-account')).toContainText('HBL');
  await page.getByRole('button', { name: 'Edit payment details' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Paid by' }).selectOption('cheque');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Payment details saved')).toBeVisible();
  await expect(page.getByTestId('pay-account')).toContainText('Cheque');
  await expect(page.getByTestId('pay-account')).not.toContainText('HBL');
});

test('loans and advances: record, recover, cancel', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Loans' }).click();
  await expect(page.getByRole('heading', { name: 'Loans and advances', level: 1 })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bilal Ahmed/ })).toContainText('Recovering');

  await page.getByRole('button', { name: 'New loan' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Employee' }).fill('Mariam');
  await page.getByRole('option', { name: /Mariam Siddiqui/ }).click();
  await drawer.getByRole('textbox', { name: 'Amount' }).fill('30000');
  await drawer.getByRole('textbox', { name: 'Monthly instalment' }).fill('50000');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByText('The instalment can’t be more than the amount.')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Monthly instalment' }).fill('10000');
  await expect(drawer.getByTestId('schedule')).toContainText('3 instalments');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Loan recorded')).toBeVisible();
  await expect(page.getByRole('row', { name: /Mariam Siddiqui/ })).toBeVisible();

  await page.getByRole('row', { name: /Bilal Ahmed/ }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByTestId('outstanding')).toContainText('40,000');
  await expect(detail.getByRole('listitem')).toHaveCount(2);
  await detail.getByRole('button', { name: 'Cancel loan' }).click();
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Cancel this loan?' })
    .getByRole('button', { name: 'Cancel loan' })
    .click();
  await expect(page.getByText('Loan cancelled')).toBeVisible();
  await detail.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.getByRole('combobox', { name: 'Status' }).selectOption('cancelled');
  await expect(page.getByRole('row', { name: /Bilal Ahmed/ })).toContainText('Cancelled');
});

test('income tax slabs and certificates', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Tax', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Income tax', level: 1 })).toBeVisible();
  await expect(page.getByTestId('tax-example')).toContainText('10,000');

  await page.getByRole('textbox', { name: 'Slab 2 rate' }).fill('abc');
  await expect(page.getByRole('alert')).toContainText('Slab 2');
  await page.getByRole('textbox', { name: 'Slab 2 rate' }).fill('6');
  await page.getByRole('button', { name: 'Save slabs' }).click();
  await expect(page.getByText('Tax slabs saved')).toBeVisible();

  // Next tax year starts empty and can copy this one.
  const year = page.getByRole('combobox', { name: 'Tax year' });
  await year.selectOption({ index: 0 });
  await expect(page.getByText('No tax withheld this year')).toBeVisible();
  await page.getByRole('button', { name: /^Copy/ }).click();
  await expect(page.getByRole('textbox', { name: 'Slab 2 rate' })).toHaveValue('6');
  await page.getByRole('button', { name: 'Save slabs' }).click();
  await expect(page.getByText('Tax slabs saved')).toBeVisible();

  await page.getByRole('link', { name: 'My payslips' }).click();
  await expect(page.getByTestId('my-loans')).toContainText('Loan');
  await page.getByRole('button', { name: 'Tax certificate' }).click();
  const cert = page.getByRole('dialog');
  await expect(cert.getByTestId('tax-total')).toBeVisible();
  await cert.getByRole('button', { name: 'Download PDF' }).click();
  await expect(page.getByText('PDF downloads aren’t set up')).toBeVisible();
});

test('one-time pay on a run: bonus, fine, import and recovery change', async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');

  await page.getByRole('link', { name: 'One-time pay' }).click();
  await expect(page.getByRole('heading', { name: 'One-time pay', level: 1 })).toBeVisible();
  await expect(page.getByText('No one-time items')).toBeVisible();

  // A taxable bonus.
  await page.getByRole('button', { name: 'Add item' }).click();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByText('Choose an employee.')).toBeVisible();
  await drawer.getByRole('combobox', { name: 'Employee' }).fill('Fatima');
  await page.getByRole('option', { name: /Fatima Noor/ }).click();
  await drawer.getByRole('textbox', { name: 'Amount' }).fill('5,000');
  await drawer.getByRole('textbox', { name: 'Shown on the payslip as' }).fill('Eid bonus');
  await drawer.getByRole('checkbox', { name: /Taxable/ }).check();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Item added')).toBeVisible();
  const bonus = page.getByRole('row', { name: /Fatima Noor/ });
  await expect(bonus).toContainText('Eid bonus');
  await expect(bonus).toContainText('On payslip');

  // Import a fine and an overtime line from a CSV; a bad row is reported.
  await page.locator('input[type=file]').setInputFiles({
    name: 'one-time.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Employee Code,Category,Label,Amount\nEMP-004,fine,Late fine,500\nEMP-005,overtime,,1200\nEMP-999,bonus,,1\n',
    ),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Row 4:')).toBeVisible();
  await dialog.getByRole('button', { name: 'Add 2 items' }).click();
  await expect(page.getByText('Added 2 items')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Late fine' })).toContainText('Hamza Raza');

  // Skip Bilal's loan instalment this month.
  const loan = page
    .getByRole('row')
    .filter({ hasText: /Bilal Ahmed/ })
    .filter({ hasText: 'owed' });
  await loan.getByRole('button', { name: /Change recovery/ }).click();
  await drawer.getByRole('radio', { name: /Skip this month/ }).check();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Recovery updated')).toBeVisible();
  await expect(loan).toContainText('Skipped this month');

  // The bonus is on Fatima's payslip.
  await page.getByRole('link', { name: 'run', exact: true }).click();
  await page.getByRole('row', { name: /Fatima Noor/ }).click();
  await expect(page.getByRole('dialog').getByRole('region', { name: 'Earnings' })).toContainText(
    'Eid bonus',
  );
});

test('attendance rules: lates, early leaving and overtime reach the payslip', async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Attendance rules' }).click();
  await expect(page.getByRole('heading', { name: 'Attendance rules', level: 1 })).toBeVisible();
  await expect(page.getByTestId('late-rule')).toHaveText('Late arrivals are not docked.');

  await page.getByRole('textbox', { name: 'Every … late marks' }).fill('3');
  await expect(page.getByTestId('late-rule')).toHaveText('Every 3 late arrivals dock half a day.');
  await page.getByRole('textbox', { name: 'Every … early leavings' }).fill('2');
  await page.getByRole('combobox', { name: 'Pay overtime on' }).selectOption('component');
  await expect(page.getByText('Choose the component overtime is paid on.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Component' }).selectOption({ label: 'Basic salary' });
  await page.getByRole('textbox', { name: 'Multiplier' }).fill('2');
  await expect(page.getByTestId('ot-example')).toContainText('833');
  await page.getByRole('button', { name: 'Save rules' }).click();
  await expect(page.getByText('Attendance rules saved')).toBeVisible();

  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');

  await page.getByRole('row', { name: /Fatima Noor/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Late arrivals (4 → half a day)');
  await page.keyboard.press('Escape');
  await page.getByRole('row', { name: /Hamza Raza/ }).click();
  const slip = page.getByRole('dialog');
  await expect(slip).toContainText('Early leaving (2 → half a day)');
  await expect(slip.getByRole('region', { name: 'Earnings' })).toContainText('Overtime (6 h)');
});

test('schemes: provident fund on payslips, members and the contributions report', async ({
  page,
}) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Schemes' }).click();
  await expect(page.getByRole('heading', { name: 'Schemes', level: 1 })).toBeVisible();
  await expect(page.getByText('No schemes yet')).toBeVisible();

  // Provident fund from the template, with a pay ceiling.
  await page.getByRole('button', { name: 'Add scheme' }).click();
  await page.getByRole('menuitem', { name: /Provident fund/ }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('textbox', { name: 'Code' })).toHaveValue('PF');
  await expect(drawer.getByTestId('scheme-example')).toContainText('10,000');
  await drawer.getByRole('textbox', { name: 'Code' }).fill('');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByText('Use 1–12 capital letters, digits or _.')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Code' }).fill('PF');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Scheme added')).toBeVisible();
  const row = page.getByRole('row', { name: /Provident fund/ });
  await expect(row).toContainText('Everyone');

  // Health insurance only for enrolled staff.
  await page.getByRole('button', { name: 'Add scheme' }).click();
  await page.getByRole('menuitem', { name: /Health insurance/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('row', { name: /Health insurance/ })).toContainText('0 enrolled');
  await page.getByRole('button', { name: 'Actions for Health insurance' }).click();
  await page.getByRole('menuitem', { name: 'Members' }).click();
  const members = page.getByRole('dialog');
  await members.getByRole('combobox', { name: 'Add a staff member' }).fill('Usman');
  await page.getByRole('option', { name: /Usman/ }).first().click();
  await members.getByRole('textbox', { name: /Member number for Usman/ }).fill('HI-501');
  await members.getByRole('button', { name: 'Save members' }).click();
  await expect(page.getByText('Members saved')).toBeVisible();
  await expect(page.getByRole('row', { name: /Health insurance/ })).toContainText('1 enrolled');

  // A run picks both up.
  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const run = page.getByRole('dialog');
  await run.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await run.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');
  await expect(page.getByTestId('employer-cost')).toContainText('The school also pays');
  await page.getByRole('row', { name: /Usman/ }).first().click();
  const slip = page.getByRole('dialog');
  await expect(slip.getByRole('region', { name: 'Deductions' })).toContainText('Provident fund');
  const schemes = slip.getByRole('region', { name: 'Schemes' });
  await expect(schemes).toContainText('Provident fund');
  await expect(schemes).toContainText('Health insurance');
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Approved');

  // The report lists approved contributions and downloads as CSV.
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Schemes' }).click();
  await page.getByRole('button', { name: 'Actions for Health insurance' }).click();
  await page.getByRole('menuitem', { name: 'Contributions' }).click();
  await expect(page.getByRole('heading', { name: 'Health insurance', level: 1 })).toBeVisible();
  await expect(page.getByRole('row', { name: /Usman/ })).toContainText('No. HI-501');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^HI-.*\.csv$/);

  // A scheme on payslips can't be deleted.
  await page.getByRole('link', { name: 'Schemes' }).first().click();
  await page.getByRole('button', { name: 'Actions for Provident fund' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Switch it off instead of deleting it.')).toBeVisible();
});

test('increments: backdated raise with preview, then arrears on the next run', async ({ page }) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const back = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const fromText = `01/${String(back.getMonth() + 1).padStart(2, '0')}/${back.getFullYear()}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Increments' }).click();
  await expect(page.getByText('No increments yet')).toBeVisible();
  await page.getByRole('link', { name: 'New increment' }).click();
  await expect(page.getByRole('heading', { name: 'New increment', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByText('Choose the date it takes effect.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Name' }).fill('Annual increment');
  const from = page.getByRole('textbox', { name: 'Takes effect from' });
  await from.fill(fromText);
  await from.press('Enter');
  await page.getByRole('textbox', { name: 'Percentage' }).fill('10');
  await page.getByRole('combobox', { name: 'Round new amounts to' }).selectOption('Nearest 1');
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByTestId('arrears-note')).toContainText('2 months already paid');
  await expect(page.getByRole('row', { name: /Imtiaz Ali/ })).toContainText('No salary yet');
  await expect(page.getByRole('button', { name: 'Apply to 12 staff' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Include Sana Malik' }).uncheck();
  await page.getByRole('button', { name: 'Apply to 11 staff' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Increment applied to 11 staff')).toBeVisible();
  await expect(page.getByRole('row', { name: /Annual increment/ })).toContainText('11');

  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const run = page.getByRole('dialog');
  await run.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await run.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');
  await page.getByRole('row', { name: /Ayesha Khan/ }).click();
  const slip = page.getByRole('dialog');
  await expect(slip.getByRole('region', { name: 'Earnings' })).toContainText('Arrears (');
  await expect(slip.getByRole('region', { name: 'Arrears' }).getByRole('listitem')).toHaveCount(2);
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.getByRole('row', { name: /Sana Malik/ }).click();
  await expect(
    page.getByRole('dialog').getByRole('region', { name: 'Earnings' }),
  ).not.toContainText('Arrears');
});

test('holds and part-payments: held pay is skipped, then settled before locking', async ({
  page,
}) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');

  // Hold one payslip while the run is computed.
  await page.getByRole('row', { name: /Usman Tariq/ }).click();
  let slip = page.getByRole('dialog');
  const payment = slip.getByRole('region', { name: 'Payment' });
  await expect(payment.getByTestId('slip-pay-state')).toHaveText('Unpaid');
  await payment.getByRole('textbox', { name: 'Hold reason' }).fill('Clearance pending');
  await payment.getByRole('button', { name: 'Hold' }).click();
  await expect(page.getByText('Payslip held')).toBeVisible();
  await expect(payment.getByTestId('slip-pay-state')).toHaveText('Held');
  await expect(payment).toContainText('Clearance pending');
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect(page.getByRole('row', { name: /Usman Tariq/ })).toContainText('Held');

  // Approve and pay: the held payslip stays unpaid, so the run can't be locked.
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Approved');
  await page.getByRole('button', { name: 'Mark paid' }).click();
  const pay = page.getByRole('dialog');
  await expect(pay.getByTestId('pay-held-note')).toContainText('1 held payslip is left unpaid');
  await pay.getByRole('button', { name: 'Mark paid' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Paid');
  await expect(page.getByTestId('run-outstanding')).toContainText('1 payslip is held');
  await expect(page.getByRole('row', { name: /Ayesha Khan/ })).toContainText('Paid');
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByText('Pay or settle every payslip before locking')).toBeVisible();
  await expect(page.getByTestId('run-status')).toHaveText('Paid');

  // Release, pay part in cash, then the rest.
  await page.getByRole('row', { name: /Usman Tariq/ }).click();
  slip = page.getByRole('dialog');
  await slip.getByRole('button', { name: 'Release' }).click();
  await expect(page.getByText('Payslip released')).toBeVisible();
  const form = slip.getByRole('form', { name: 'Record payment' });
  await form.getByRole('textbox', { name: 'Amount' }).fill('999999999');
  await form.getByRole('button', { name: 'Record payment' }).click();
  await expect(form).toContainText('more than what is owed');
  await form.getByRole('textbox', { name: 'Amount' }).fill('10000');
  await form.getByRole('combobox', { name: 'Paid by' }).selectOption('cash');
  await form.getByRole('textbox', { name: 'Reference' }).fill('Receipt 41');
  await form.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Payment recorded')).toBeVisible();
  await expect(slip.getByTestId('slip-pay-state')).toHaveText('Part-paid');
  await expect(slip.getByRole('list', { name: 'Payments' })).toContainText('Receipt 41');
  await form.getByRole('button', { name: 'Record payment' }).click(); // the rest, prefilled
  await expect(slip.getByTestId('slip-pay-state')).toHaveText('Paid');
  await expect(slip.getByRole('list', { name: 'Payments' }).getByRole('listitem')).toHaveCount(2);
  await expect(slip.getByRole('form', { name: 'Record payment' })).toHaveCount(0);
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();

  await expect(page.getByTestId('run-outstanding')).toHaveCount(0);
  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Locked');
});

test('payslips out: options, extras on the payslip, emailing a run and on lock', async ({
  page,
}) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Payslip options' }).click();
  await expect(page.getByRole('heading', { name: 'Payslip options', level: 1 })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Year to date' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Save options' })).toBeDisabled();
  await page.getByRole('switch', { name: 'Leave balance' }).click();
  await page.getByRole('switch', { name: 'Attendance' }).click();
  await page.getByRole('switch', { name: 'Email payslips when a run is locked' }).click();
  await page.getByRole('button', { name: 'Save options' }).click();
  await expect(page.getByText('Payslip options saved')).toBeVisible();

  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');
  await expect(page.getByRole('button', { name: 'Email payslips' })).toHaveCount(0);

  // The payslip shows the chosen extras.
  await page.getByRole('row', { name: /Usman Tariq/ }).click();
  let slip = page.getByRole('dialog');
  await expect(slip.getByRole('region', { name: 'Year to date' })).toContainText('tax year');
  await expect(slip.getByRole('region', { name: 'Leave balance' })).toContainText('Casual leave');
  await expect(slip.getByTestId('slip-attendance')).toContainText('on leave');
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();

  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('button', { name: 'Mark paid' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark paid' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Paid');

  // Email one payslip from its drawer.
  await page.getByRole('row', { name: /Ayesha Khan/ }).click();
  slip = page.getByRole('dialog');
  await slip.getByRole('button', { name: 'Email', exact: true }).click();
  await expect(page.getByText('Payslip emailed')).toBeVisible();
  await expect(slip.getByTestId('slip-emailed')).toContainText('Emailed once');
  await slip.getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect(page.getByTestId('run-emailed')).toHaveText('1 of 12 payslips emailed');

  // Email the whole run: two staff have no address.
  await page.getByRole('button', { name: 'Email payslips' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText('1 were emailed before');
  await confirm.getByRole('button', { name: 'Email payslips' }).click();
  await expect(page.getByText('10 payslips emailed · 2 without an email address')).toBeVisible();
  await expect(page.getByText('No email address for Kashif Iqbal, Rashid Mehmood.')).toBeVisible();
  await expect(page.getByTestId('run-emailed')).toHaveText('10 of 12 payslips emailed');

  await page.getByRole('button', { name: 'Lock' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Locked');
  await page.getByRole('row', { name: /Ayesha Khan/ }).click();
  await expect(page.getByRole('dialog').getByTestId('slip-emailed')).toContainText(
    'Emailed 3 times',
  );
});

test('expense claims: decide, pay from Accounts, claim your own and pay with salary', async ({
  page,
}) => {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  await loginDemo(page);
  await openSection(page, 'Payroll');
  await page.getByRole('link', { name: 'Claims', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Expense claims', level: 1 })).toBeVisible();

  // Approve part of a claim for Accounts to pay, then pay it.
  await page.getByRole('row', { name: /Taxi to the board office/ }).click();
  let drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('claim-receipts')).toContainText('receipt.pdf');
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await drawer.getByLabel('Amount to approve').fill('2000');
  await drawer.getByLabel('Pay it').selectOption('accounts');
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await expect(drawer.getByTestId('claim-state')).toHaveText('Approved');
  await expect(drawer.getByTestId('claim-progress')).toHaveText('Approved; Accounts will pay it.');
  await drawer.getByRole('button', { name: 'Pay from Accounts' }).click();
  await drawer.getByLabel('Paid from').selectOption('cash');
  await drawer.getByRole('button', { name: 'Record payment' }).click();
  await expect(drawer.getByTestId('claim-state')).toHaveText('Paid');
  await drawer.getByRole('button', { name: 'Close', exact: true }).last().click();

  // Rejecting needs a reason.
  await page.getByRole('row', { name: /Science fair materials/ }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(drawer.getByText('Say why the claim is rejected.')).toBeVisible();
  await drawer.getByLabel('Why is it rejected?').fill('Bought from the school store already.');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(drawer.getByTestId('claim-state')).toHaveText('Rejected');
  await drawer.getByRole('button', { name: 'Close', exact: true }).last().click();

  // No one decides their own claim.
  await page.getByRole('row', { name: /Parent meeting travel/ }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await drawer.getByRole('button', { name: 'Approve' }).click();
  await expect(drawer.getByRole('alert')).toContainText('You can’t decide your own claim.');
  await drawer.getByRole('button', { name: 'Back' }).click();
  await drawer.getByRole('button', { name: 'Close', exact: true }).last().click();

  // Claim something yourself with a receipt, then withdraw it.
  await page.getByRole('link', { name: 'My claims' }).click();
  await expect(page.getByRole('heading', { name: 'My expense claims', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'New claim' }).first().click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Submit claim' }).click();
  await expect(drawer.getByText('Say what the expense was for.')).toBeVisible();
  await drawer.getByLabel('What was it for?').fill('Printer ink for the staff room');
  await drawer.getByLabel('Category').selectOption('supplies');
  await drawer.getByLabel('Amount').fill('1850');
  await drawer.locator('input[type=file]').setInputFiles({
    name: 'ink.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 receipt'),
  });
  await expect(drawer.getByText('ink.pdf')).toBeVisible();
  await drawer.getByRole('button', { name: 'Submit claim' }).click();
  await expect(page.getByText('Claim submitted')).toBeVisible();
  const row = page.getByRole('row', { name: /Printer ink for the staff room/ });
  await expect(row).toContainText('Waiting for approval');
  await row.click();
  drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('claim-receipts')).toContainText('ink.pdf');
  await drawer.getByRole('button', { name: 'Withdraw' }).click();
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Withdraw this claim?' })
    .getByRole('button', { name: 'Withdraw' })
    .click();
  await expect(drawer.getByTestId('claim-state')).toHaveText('Withdrawn');
  await drawer.getByRole('button', { name: 'Close', exact: true }).last().click();

  // An approved claim for payroll is paid on the next run as a non-taxable line.
  await page.getByRole('link', { name: 'Runs' }).click();
  await page.getByRole('button', { name: 'New run' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Month' }).selectOption(thisMonth);
  await drawer.getByRole('button', { name: 'Create and compute' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Computed');
  await page.getByRole('row', { name: /Ayesha Khan/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Reimbursement · Phonics workshop fee');
});
