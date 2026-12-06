import { expect, test } from '@playwright/test';

/** The parents' app in demo mode: sign in, switch child, read and acknowledge a notice, sign out. */
test('demo family: home, notices and sign out', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Campus OS' })).toBeVisible();

  // Signing in needs both fields.
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter your email or phone');

  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page).toHaveURL(/\/tabs\/home$/);
  await expect(page.getByText('Hello, Imran')).toBeVisible();
  await expect(page.getByTestId('child-card')).toContainText('Ahmed Khan');

  // Two children: switch to Ayesha.
  await page.locator('m-child-switcher button:visible', { hasText: 'Ayesha' }).click();
  await expect(page.getByTestId('child-card')).toContainText('Class 4 B');

  // The choice survives a reload (demo session and child are remembered on the device).
  await page.reload();
  await expect(page.getByTestId('child-card')).toContainText('Ayesha Khan');

  // Notices: one asks for a reply.
  await page.getByRole('tab', { name: 'Notices' }).click();
  const notice = page.getByTestId('notice-n-1');
  await expect(notice).toContainText('Reply needed');
  await notice.click();
  await expect(page.getByRole('heading', { name: 'Winter vacation' })).toBeVisible();
  await page.getByRole('button', { name: 'I have read this' }).click();
  await expect(page.getByTestId('acknowledged')).toBeVisible();

  // Sign out.
  await page.getByRole('tab', { name: 'More' }).click();
  await page.getByText('Sign out').click();
  await page.locator('ion-alert').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
