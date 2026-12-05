import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Front office' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('run the front desk: visitors, a gate pass, post and call follow-ups', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Front office');
  await expect(page.getByRole('heading', { name: 'Visitors', level: 1 })).toBeVisible();

  // A visitor arrives to meet the principal.
  await page.getByRole('button', { name: 'Check in' }).first().click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Visitor name' }).fill('Zain Ali');
  await drawer.getByRole('textbox', { name: 'Or meeting' }).fill('Principal');
  await drawer.getByRole('textbox', { name: 'Badge no.' }).fill('V-21');
  await drawer.getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByTestId('visitor-Zain Ali')).toContainText('Inside');

  // Another visitor leaves.
  await page.getByRole('switch', { name: 'Inside now' }).click();
  await page
    .getByTestId('visitor-Khalid Mehmood')
    .getByRole('button', { name: 'Check out' })
    .click();
  await expect(page.getByText('Checked out')).toBeVisible();
  await expect(page.getByTestId('visitor-Khalid Mehmood')).toHaveCount(0);

  // Ali leaves early with his father; his uncle may not collect him.
  await openTab(page, 'Gate passes');
  await page.getByRole('button', { name: 'Issue pass' }).click();
  const gp = page.getByRole('dialog');
  await expect(gp.getByRole('heading', { name: 'Issue a gate pass' })).toBeVisible();
  // Pick with the keyboard: the drawer may still be sliding in, leaving the list off-screen.
  const student = gp.getByRole('combobox', { name: 'Student' });
  await student.fill('ali');
  await expect(page.getByRole('option', { name: /Ali Raza/ })).toHaveCount(1);
  await student.press('ArrowDown');
  await student.press('Enter');
  await expect(gp.getByTestId('pickup-Imran Ahmed')).toContainText('Not allowed to collect');
  await gp.getByTestId('pickup-Raza Ahmed').click();
  await gp.getByRole('textbox', { name: 'Reason for leaving' }).fill('Doctor’s appointment');
  await gp.getByRole('button', { name: 'Issue pass' }).click();
  await expect(page.getByText('Gate pass GP-00003')).toBeVisible();
  const row = page.getByTestId('pass-Ali Raza');
  await expect(row).toContainText('Raza Ahmed');
  await row.getByRole('button', { name: 'Mark back' }).click();
  await expect(page.getByText('Back in school')).toBeVisible();

  // A letter for the principal is handed over.
  await openTab(page, 'Post');
  await page.getByRole('switch', { name: 'Not handed over' }).click();
  await page
    .getByTestId('post-Board of Secondary Education')
    .getByRole('button', { name: 'Hand over' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hand over' }).click();
  await expect(page.getByText('To Principal')).toBeVisible();
  await expect(page.getByText('Everything is handed over')).toBeVisible();

  // Call back yesterday's enquiry.
  await openTab(page, 'Calls');
  await page.getByRole('switch', { name: 'Follow-ups due' }).click();
  const call = page.getByTestId('call-Mrs. Tahira');
  await expect(call).toContainText('Due');
  await call.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No follow-ups due')).toBeVisible();
});
