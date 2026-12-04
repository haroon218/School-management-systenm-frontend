import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('enter marks for a section, submit and approve them', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Exams & Results');
  await expect(page.getByRole('heading', { name: 'Exams', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: /First Term 2026/ }).click();
  await expect(page.getByRole('heading', { name: 'First Term 2026', level: 1 })).toBeVisible();

  await page.getByRole('tab', { name: /Mark sheets/ }).click();
  await page.getByRole('link', { name: /^Mathematics, Class 5 · A: Draft, 0 of/ }).click();
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();

  const cells = page.getByRole('textbox', { name: /^Marks for / });
  await cells.first().waitFor();
  const n = await cells.count();
  await cells.nth(0).fill('120');
  await expect(page.getByText(/0 to 100/).first()).toBeVisible();
  await cells.nth(0).fill('88.5');
  await cells.nth(1).fill('A'); // absent
  for (let i = 2; i < n; i++) await cells.nth(i).fill(String(40 + i));

  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Approve' });
  if (
    await confirm.waitFor({ timeout: 2000 }).then(
      () => true,
      () => false,
    )
  )
    await confirm.click();
  await expect(page.getByText(/Approved by/)).toBeVisible();
  await expect(cells.first()).toBeDisabled();
});

test('view results, add a remark, open the report card and see promotion suggestions', async ({
  page,
}) => {
  await loginDemo(page);
  await openSection(page, 'Exams & Results');
  await page.getByRole('link', { name: /Unit Test — August/ }).click();
  await page.getByRole('link', { name: 'Results', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Unit Test — August · Results', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Pass rate')).toBeVisible();

  // Filter to one section, then open the first student.
  await page.getByRole('combobox', { name: 'Class' }).selectOption({ label: 'Class 4' });
  await page.getByRole('combobox', { name: 'Section' }).selectOption({ label: 'Section A' });
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toContainText('Class 4 A');
  await rows.first().getByRole('button').click();
  const drawer = page.getByRole('dialog');
  await drawer.getByLabel('Class teacher’s remarks').fill('Steady progress.');
  await drawer.getByRole('button', { name: 'Save remarks' }).click();
  await expect(page.getByText('Remarks saved')).toBeVisible();
  await expect(rows.first()).toContainText('has remarks');

  await rows.first().getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Report card' }).click();
  await expect(page.getByRole('heading', { name: 'Report card', level: 1 })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Report card' })).toContainText(
    'Steady progress.',
  );
  await page.getByRole('button', { name: 'PDF' }).click();
  await expect(page.getByText(/use Print instead/)).toBeVisible();

  // Combined result → promotion suggestions.
  await page.getByRole('link', { name: 'Exams', exact: true }).first().click();
  await page
    .getByRole('navigation', { name: 'Exams' })
    .getByRole('link', { name: 'Combined results' })
    .click();
  await page.getByRole('link', { name: 'Summer Tests Combined' }).click();
  await page.getByRole('tab', { name: 'Promotion' }).click();
  await expect(page.getByRole('table', { name: 'Promotion suggestions' })).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Results published', { exact: true })).toBeVisible();
});
