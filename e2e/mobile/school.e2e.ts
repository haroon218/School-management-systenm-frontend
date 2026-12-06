import { expect, test } from '@playwright/test';

/** The parents' app in demo mode: the class timetable and published results. */
test('demo family: timetable and results', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page).toHaveURL(/\/tabs\/home$/);
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();

  // Timetable: pick Wednesday; five lessons.
  await page.getByText('Timetable', { exact: true }).click();
  await page.locator('ion-segment-button', { hasText: /^Wed/ }).click();
  await expect(page.locator('[data-testid^="lesson-"]')).toHaveCount(5);
  await expect(page.getByTestId('lesson-P1')).toContainText('08:00–08:40');
  await page.locator('m-timetable-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-timetable-page')).toHaveCount(0);

  // Results: the mid-term with its subjects.
  await page.getByText('Results', { exact: true }).click();
  await expect(page.getByTestId('result-First term')).toContainText('72%');
  await page.getByTestId('result-Mid-term').click();
  await expect(page.getByTestId('result-pct')).toHaveText('78.5%');
  await expect(page.getByTestId('subject-Maths')).toContainText('91 / 100');
  await expect(page.getByText('works hard')).toBeVisible();
  // No report card download in the demo.
  await expect(page.getByRole('button', { name: 'Report card (PDF)' })).toHaveCount(0);
});
