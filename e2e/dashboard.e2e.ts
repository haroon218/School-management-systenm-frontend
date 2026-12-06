import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('demo login lands on the admin dashboard', async ({ page }) => {
  await loginDemo(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sana');
  await expect(page.getByText('Active students')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Key metrics' }).getByText('1,248')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Unpaid fees by age' })).toBeVisible();
});

test('the fee desk dashboard is the fees landing page', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Fees');
  await expect(page).toHaveURL(/\/fees$/);
  await expect(page.getByRole('heading', { name: 'Fee desk' })).toBeVisible();
  await expect(page.getByText('Collected today')).toBeVisible();
  await expect(page.getByText('Largest overdue balances')).toBeVisible();
});

test("a teacher's day: lessons, registers, marks and homework", async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'My day');
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sana');
  const glance = page.getByRole('region', { name: 'Your day at a glance' });
  await expect(glance.getByText('Lessons today')).toBeVisible();
  await expect(page.getByTestId('lesson-Period 7')).toContainText(
    'Bilal Hussain covers this lesson',
  );
  await expect(page.getByTestId('lesson-Period 4').getByText('Cover')).toBeVisible();
  await expect(
    page.getByTestId('register-Grade 7B').getByRole('link', { name: 'Take' }),
  ).toBeVisible();
  await expect(page.getByText('Check the marks of roll numbers 4 and 17.')).toBeVisible();
  await page.getByRole('link', { name: /Fractions worksheet/ }).click();
  await expect(page).toHaveURL(/\/learning\/demo-hw-1$/);
});
