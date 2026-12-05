import { type Page, expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('record an achievement, see it on the profile and award house points', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/achievements');
  await expect(page.getByRole('heading', { name: 'Achievements', level: 1 })).toBeVisible();
  await expect(page.getByTestId('achievement-District football final')).toContainText('Winner');

  await page.getByRole('button', { name: 'Record achievement' }).click();
  const drawer = page.getByRole('dialog');
  const student = drawer.getByRole('combobox', { name: 'Student' });
  await student.fill('Noor');
  await expect(page.getByRole('option', { name: /Noor Malik/ })).toHaveCount(1);
  await student.press('ArrowDown');
  await student.press('Enter');
  await drawer.getByRole('textbox', { name: 'Achievement' }).fill('Science olympiad');
  await drawer.getByRole('combobox', { name: 'Level' }).selectOption({ label: 'National' });
  await drawer.getByRole('textbox', { name: 'Position' }).fill('Gold');
  await drawer.getByRole('button', { name: 'Save' }).click();
  const row = page.getByTestId('achievement-Science olympiad');
  await expect(row).toContainText('Noor Malik');
  await expect(row).toContainText('National');

  // Filters narrow the list.
  await page.getByRole('combobox', { name: 'Level' }).selectOption({ label: 'District' });
  await expect(page.getByTestId('achievement-Science olympiad')).toBeHidden();
  await expect(page.getByTestId('achievement-District football final')).toBeVisible();

  // The student's profile lists their achievements.
  await navigate(page, '/students/stu-1');
  await page.getByRole('tab', { name: /Achievements/ }).click();
  await expect(page.getByTestId('profile-achievement-Inter-school spelling bee')).toContainText(
    'Runner-up',
  );

  // House points: award, and take back your own.
  await navigate(page, '/house-points');
  await expect(page.getByRole('heading', { name: 'House points', level: 1 })).toBeVisible();
  await expect(page.getByTestId('house-Jinnah')).toContainText('30');
  await page.getByRole('button', { name: 'Award points' }).click();
  const award = page.getByRole('dialog');
  await award.getByRole('combobox', { name: 'House' }).selectOption({ label: 'Sir Syed' });
  await award.getByRole('spinbutton', { name: 'Points' }).fill('40');
  await award.getByRole('textbox', { name: 'Reason' }).fill('Debate champions');
  await award.getByRole('button', { name: 'Award' }).click();
  await expect(page.getByTestId('house-Sir Syed')).toContainText('50');
  await expect(page.getByTestId('house-Sir Syed')).toContainText('#1');

  await page.getByRole('button', { name: 'Take back Debate champions' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Take back' }).click();
  await expect(page.getByTestId('points-Debate champions')).toBeHidden();
  await expect(page.getByTestId('house-Sir Syed')).toContainText('10');
  await expect(page.getByRole('button', { name: 'Take back Sports day relay' })).toHaveCount(0);
});

test('a family sees their child’s achievements; the calendar shows school events', async ({
  page,
}) => {
  await loginDemo(page);
  await navigate(page, '/achievements/my');
  await expect(page.getByRole('heading', { name: 'Achievements', level: 1 })).toBeVisible();
  await expect(page.getByTestId('my-achievement-Inter-school spelling bee')).toContainText(
    'Inter-school',
  );

  await navigate(page, '/settings/calendar');
  const trip = page.getByRole('button', { name: /Science museum trip/ }).first();
  await expect(trip).toBeVisible();
  await trip.click();
  await expect(page.getByRole('heading', { name: 'Science museum trip', level: 1 })).toBeVisible();
});
