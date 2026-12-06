import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('plan & billing: current plan, usage meters and plan comparison', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Settings');
  await page.getByRole('link', { name: /Plan & billing/ }).click();
  await expect(page.getByRole('heading', { name: 'Plan & billing', level: 1 })).toBeVisible();

  const hero = page.getByTestId('plan-hero');
  await expect(hero).toContainText('Growth');
  await expect(hero).toContainText('/ year');
  await expect(page.getByTestId('plan-status')).toHaveText(/Active/);

  await expect(page.getByTestId('meter-students')).toContainText('1,248');
  await expect(page.getByTestId('meter-storage_mb')).toContainText('18.4 GB');
  await expect(page.getByRole('meter', { name: /SMS this month/ })).toHaveAttribute(
    'aria-valuenow',
    '86',
  );
  await expect(page.getByTestId('tight-meters')).toContainText('SMS this month');

  await expect(page.getByTestId('modules')).toContainText('Attendance');
  await expect(page.getByTestId('module-M16')).toContainText('Add-on');
  await expect(page.getByTestId('module-M01')).toContainText('Core');

  await expect(page.getByTestId('plan-growth')).toContainText('Current plan');
  await expect(page.getByTestId('plan-enterprise')).toContainText('Custom');
  await expect(page.getByTestId('plan-starter')).toContainText('billed yearly');
  await page.getByRole('radio', { name: /Monthly/ }).click();
  await expect(page.getByTestId('plan-starter')).toContainText('Billed monthly');
  await expect(page.getByTestId('plan-growth')).toContainText('$149');
});
