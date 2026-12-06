import { expect, test } from '@playwright/test';

/** The parents' app in demo mode: homework to hand in and study materials. */
test('demo family: homework and materials', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page).toHaveURL(/\/tabs\/home$/);
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();
  await expect(page.getByTestId('glance-homework')).toContainText('2 to do');

  // Hand in the English paragraph.
  await page.getByTestId('glance-homework').click();
  await page.getByTestId('hw-My weekend — a short paragraph').click();
  await expect(page.getByTestId('hw-status')).toHaveText('To do');
  await page.getByRole('textbox', { name: 'Answer' }).fill('We went to the zoo and saw a lion.');
  await page.getByRole('button', { name: 'Hand in', exact: true }).click();
  await expect(page.getByTestId('hw-status')).toHaveText('Handed in');
  await page.locator('m-homework-item-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-homework-item-page')).toHaveCount(0);
  await expect(page.getByTestId('hw-My weekend — a short paragraph')).toContainText('Handed in');

  // Marked work shows the teacher's marks.
  await page.getByTestId('hw-Parts of a plant').click();
  await expect(page.getByTestId('hw-marks')).toHaveText('9 / 10');
  await expect(page.getByText('Neat labels')).toBeVisible();
  await expect(page.getByRole('button', { name: /Hand in/ })).toHaveCount(0);
  await page.locator('m-homework-item-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-homework-item-page')).toHaveCount(0);
  await page.locator('m-homework-page ion-back-button:not(.ion-cloned-element)').click();

  // A teacher's note opens in place.
  await page.locator('m-home-page a', { hasText: 'Materials' }).click();
  await page.getByTestId('material-Plant words to learn').click();
  await expect(page.locator('ion-alert')).toContainText('Roots drink water');
});
