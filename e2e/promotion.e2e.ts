import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('promote a class into next year, with one student leaving', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Students');
  await page
    .getByRole('link', { name: 'Year-end promotion' })
    .or(page.getByRole('button', { name: 'Year-end promotion' }))
    .click();
  await expect(page.getByRole('heading', { name: 'Year-end promotion', level: 1 })).toBeVisible();

  const classes = page.getByRole('list', { name: 'Classes' });
  const first = classes.getByRole('button').filter({ hasText: 'to decide' }).first();
  const name = (await first.locator('span').first().textContent())!.trim();
  await first.click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();

  const decision = page.getByRole('combobox', { name: /^Decision for / }).first();
  await decision.selectOption('leave');
  await page.getByRole('textbox', { name: 'Reason for leaving' }).fill('Family moved');
  await page.getByRole('button', { name: /^Apply to \d+ students?$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText(new RegExp(`${name}: \\d+ students? moved on`))).toBeVisible();
  await expect(classes.getByRole('button', { name: new RegExp(name) })).toContainText('Done');
});
