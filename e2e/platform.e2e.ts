import { expect, test } from '@playwright/test';

test('platform console: overview, schools and a lifecycle move', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Or explore the platform console' }).click();
  await expect(page).toHaveURL(/\/platform$/);
  await expect(page.getByRole('heading', { name: 'Platform overview', level: 1 })).toBeVisible();
  await expect(page.getByTestId('mrr-hero')).toContainText('Monthly recurring revenue');
  await expect(page.getByTestId('trials-ending')).toContainText('The City School Gulberg');
  await expect(page.getByTestId('attention')).toContainText('Riverside Academy');

  // Schools: status tabs and search.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Schools' })
    .click();
  await expect(page.getByTestId('tenants')).toContainText('Greenfield Grammar School');
  await page.getByRole('tab', { name: /Suspended/ }).click();
  await expect(page.getByTestId('tenants').locator('tbody tr')).toHaveCount(1);
  await page.getByRole('tab', { name: /^All/ }).click();
  await page.getByRole('searchbox', { name: 'Search by name or address' }).fill('gulberg');
  await page.getByRole('searchbox', { name: 'Search by name or address' }).press('Enter');
  await expect(page.getByTestId('tenants').locator('tbody tr')).toHaveCount(1);

  // A trial converts: activate it and put it on Growth, yearly.
  await page.getByRole('link', { name: 'The City School Gulberg' }).click();
  await expect(page.getByTestId('tenant-status')).toHaveText('Trial');
  await page.getByRole('button', { name: 'Change status' }).click();
  const status = page.getByRole('dialog');
  await status.getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByTestId('tenant-status')).toHaveText('Active');
  await expect(page.getByTestId('history')).toContainText('Trial → Active');

  await page.getByRole('button', { name: 'Change plan' }).click();
  const plan = page.getByRole('dialog');
  await plan.getByRole('radio', { name: 'Yearly' }).click();
  await plan.getByRole('radio', { name: /^Growth/ }).click();
  await plan.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByTestId('tenant-plan')).toHaveText('Growth');
  await expect(page.getByTestId('tenant-mrr')).toContainText('124.17');

  // Growth has no library: switch it on as an add-on, then hand it back to the plan.
  const modules = page.getByTestId('modules');
  const library = modules.getByRole('switch', { name: 'Library' });
  await expect(library).toHaveAttribute('aria-checked', 'false');
  await expect(modules.getByRole('switch', { name: 'Students & guardians' })).toBeDisabled();
  await library.click();
  await expect(page.getByTestId('module-M16')).toContainText('Add-on');
  await expect(library).toHaveAttribute('aria-checked', 'true');
  await library.click();
  await expect(page.getByTestId('module-M16')).toContainText('Not in plan');

  // Suspending needs a reason.
  await page.getByRole('button', { name: 'Change status' }).click();
  await status.locator('label').filter({ hasText: 'Pause access' }).click();
  const go = status.getByRole('button', { name: 'Suspend' });
  await expect(go).toBeDisabled();
  await status.getByLabel('Reason').fill('Chargeback under review');
  await go.click();
  await expect(page.getByTestId('tenant-status')).toHaveText('Suspended');
  await expect(
    page.getByRole('status').filter({ hasText: 'This school is suspended' }),
  ).toContainText('Chargeback under review');
});
