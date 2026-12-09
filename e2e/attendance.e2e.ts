import { expect, test } from '@playwright/test';
import { loginDemo, openPage, openSection } from './helpers';

test('take a register and see it in the monthly register', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Attendance');
  await expect(page.getByRole('heading', { name: 'Attendance', level: 1 })).toBeVisible();
  await expect(page.getByText('Registers taken')).toBeVisible();

  // An untaken register sorts first; open it from its Mark button.
  await page.getByRole('table').getByRole('link', { name: 'Mark', exact: true }).first().click();
  await expect(page).toHaveURL(/\/attendance\/mark\?.*section=/);
  await expect(page.getByText('Everyone starts as present')).toBeVisible();

  // Mark the first student absent with the keyboard, the second late by clicking.
  const rows = page.locator('app-mark-grid li');
  await rows.first().focus();
  await page.keyboard.press('a');
  await rows.nth(1).getByRole('radio', { name: 'Late' }).click();
  await expect(rows.first().getByRole('radio', { name: 'Absent' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await rows.first().getByRole('textbox').fill('Fever');

  await page.getByRole('button', { name: 'Save register' }).click();
  await expect(page.getByText('Attendance saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();

  await page
    .getByRole('navigation', { name: 'Attendance' })
    .getByRole('link', { name: 'Monthly register' })
    .click();
  await expect(page.getByRole('heading', { name: 'Monthly register' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/attendance\/students\//);
  await expect(page.getByText('Recent absences')).toBeVisible();
});

test('staff attendance', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Attendance');
  await page
    .getByRole('navigation', { name: 'Attendance' })
    .getByRole('link', { name: 'Staff' })
    .click();
  await expect(page.getByRole('heading', { name: 'Staff attendance' })).toBeVisible();
  const first = page.locator('app-mark-grid li').first();
  await first.getByRole('radio', { name: 'Leave' }).click();
  await page.getByRole('button', { name: 'Save attendance' }).click();
  await expect(page.getByText('Staff attendance saved')).toBeVisible();
});

test('staff attendance: early leaving and overtime', async ({ page }) => {
  await loginDemo(page);
  await openPage(page, 'Attendance', 'Staff');
  const row = page.locator('app-mark-grid li').nth(1);
  await row.getByRole('radio', { name: 'Late' }).click();
  await row.getByRole('checkbox', { name: /^Left early/ }).check();
  await row.getByRole('textbox', { name: /^Overtime hours/ }).fill('20');
  await expect(page.getByRole('button', { name: 'Save attendance' })).toBeDisabled();
  await row.getByRole('textbox', { name: /^Overtime hours/ }).fill('1.5');
  await page.getByRole('button', { name: 'Save attendance' }).click();
  await expect(page.getByText('Staff attendance saved')).toBeVisible();
  await expect(row.getByRole('textbox', { name: /^Overtime hours/ })).toHaveValue('1.5');
  await expect(row.getByRole('checkbox', { name: /^Left early/ })).toBeChecked();
  // Marking absent clears them.
  await row.getByRole('radio', { name: 'Absent' }).click();
  await expect(row.getByRole('checkbox', { name: /^Left early/ })).toHaveCount(0);
});
