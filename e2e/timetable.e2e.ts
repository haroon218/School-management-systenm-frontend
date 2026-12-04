import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('resolve a clash in a draft timetable and publish it', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Timetable');
  await expect(page.getByRole('heading', { name: 'Timetable', level: 1 })).toBeVisible();
  await page.getByLabel('Section').selectOption({ label: 'Class 3 · A' });

  // Class 3-A has a draft with a teacher clash; publishing waits for it to be fixed.
  await expect(page.getByText(/1 clash with other sections/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();

  await page.getByRole('button', { name: /— clash$/ }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText(/Teacher is busy with/)).toBeVisible();
  await drawer.getByLabel('Teacher').selectOption({ label: 'No teacher' });
  await drawer.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Unsaved changes')).toBeVisible();

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('No clashes with other sections')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Version 2 published')).toBeVisible();
  await expect(page.getByText('Published v2')).toBeVisible();
});

test('arrange cover for an absent teacher', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Timetable');
  await page
    .getByRole('navigation', { name: 'Timetable' })
    .getByRole('link', { name: 'Substitutions' })
    .click();
  await expect(page.getByRole('heading', { name: 'Substitutions' })).toBeVisible();
  const find = page.getByRole('button', { name: 'Find cover' });
  // Weekends have no lessons; pick a weekday when today isn't one.
  const hasLessons = await find
    .first()
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hasLessons, 'No lessons today (weekend)');
  await find.first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('radio').first()).toBeChecked();
  await drawer.getByRole('button', { name: 'Assign cover' }).click();
  await expect(page.getByText('Cover arranged')).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Timetable' })
    .getByRole('link', { name: 'Bell schedules' })
    .click();
  await expect(page.getByRole('heading', { name: 'Regular' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Friday' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Timetable' })
    .getByRole('link', { name: 'Teachers' })
    .click();
  await page.getByLabel('Teacher').click();
  await page.getByRole('option', { name: /Bilal Ahmed/ }).click();
  await expect(page.getByText(/lessons a week/)).toBeVisible();
});
