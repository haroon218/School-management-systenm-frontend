import { expect, test } from '@playwright/test';

/** Campus in the demo: the school bus, library books and store purchases. */
test('demo family: transport, library and store', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();

  // Transport: route, stop, crew and a missed morning pickup.
  await page.locator('m-home-page a', { hasText: 'Transport' }).click();
  await expect(page.getByTestId('ride')).toContainText('Route 2 — Model Town');
  await expect(page.getByTestId('ride')).toContainText('07:10');
  await expect(page.getByRole('link', { name: 'Call Muhammad Aslam' })).toHaveAttribute(
    'href',
    'tel:+92 300 1234567',
  );
  await expect(page.locator('m-transport-page').getByText('AM missed')).toHaveCount(1);
  // Ayesha doesn't ride a bus.
  const kids = page.locator('m-transport-page m-child-switcher button');
  await kids.filter({ hasText: 'Ayesha' }).click();
  await expect(page.getByText('No school transport')).toBeVisible();
  await kids.filter({ hasText: 'Ahmed' }).click();
  await expect(page.getByTestId('ride')).toBeVisible();
  await page.locator('m-transport-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-transport-page')).toHaveCount(0);

  // Library: one book late, a reservation ready to collect.
  await page.locator('m-home-page a', { hasText: 'Library' }).click();
  await expect(page.getByTestId('lib-late')).toHaveText('1');
  await expect(page.getByTestId('loan-Oxford Phonics Reader 3')).toContainText('2 days late');
  await expect(page.getByTestId('hold-Matilda')).toContainText('Ready to collect');
  await expect(page.getByText('fine added to the fee invoice')).toBeVisible();

  // Store purchases from the Fees tab, for both children.
  await page.getByRole('tab', { name: 'Fees' }).click();
  await page.getByTestId('store-link').click();
  await expect(page.getByTestId('sale-SAL-00042')).toContainText('Added to INV-00161');
  await expect(page.getByTestId('sale-SAL-00031')).toContainText('Ayesha Khan');
});
