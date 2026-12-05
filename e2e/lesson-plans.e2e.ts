import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Learning' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('plan lessons, mark one done and follow syllabus coverage', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Learning');

  // The week's plans: mark today's lesson done with a reflection.
  await openTab(page, 'Lesson plans');
  await expect(page.getByRole('heading', { name: 'Lesson plans', level: 1 })).toBeVisible();
  const today = page.getByTestId('plan-Halves and quarters of amounts');
  await expect(today).toContainText('Planned');
  await today.getByRole('button', { name: 'Halves and quarters of amounts' }).click();
  let drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('lesson-status')).toContainText('Planned');
  await drawer.getByRole('textbox', { name: 'Reflection' }).fill('Used paper plates.');
  await drawer.getByRole('button', { name: 'Mark done' }).click();
  await expect(page.getByText('Lesson updated')).toBeVisible();
  await expect(today).toContainText('Done');

  // Plan a new lesson linked to the syllabus.
  await page.getByRole('button', { name: 'Plan a lesson' }).click();
  drawer = page.getByRole('dialog');
  await drawer
    .getByRole('combobox', { name: 'Class and subject' })
    .selectOption({ label: 'Grade 5 A · Mathematics' });
  await drawer
    .getByRole('combobox', { name: 'Syllabus unit' })
    .selectOption({ label: 'Shapes and space' });
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Shape hunt');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Lesson planned')).toBeVisible();
  await expect(page.getByTestId('plan-Shape hunt')).toContainText('Shapes and space');

  // Coverage: three of five topics are now covered in Grade 5 A maths.
  await openTab(page, 'Syllabus');
  await expect(page.getByRole('heading', { name: 'Syllabus coverage', level: 1 })).toBeVisible();
  const row = page.getByTestId('cov-Grade 5 A Mathematics');
  await expect(row).toContainText('3/5 · 60%');
  await row.getByRole('link', { name: 'Syllabus' }).click();
  await expect(
    page.getByRole('heading', { name: 'Mathematics · Grade 5', level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId('syllabus-summary')).toContainText('3 of 5 topics covered');
  await expect(page.getByTestId('unit-Fractions')).toContainText('In progress');
  await expect(page.getByTestId('unit-Numbers')).toContainText('Covered');

  // Edit the syllabus: a new unit with a topic; a unit with lessons can't be deleted.
  await page.getByRole('button', { name: 'Add unit' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Data handling');
  await drawer.getByRole('spinbutton', { name: 'Planned periods' }).fill('4');
  await drawer.getByRole('button', { name: 'Save' }).click();
  const data = page.getByTestId('unit-Data handling');
  await expect(data).toContainText('4 periods planned');
  await data.getByRole('button', { name: 'Add topic' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Title' }).fill('Tally charts');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('topic-Tally charts')).toBeVisible();
  await expect(page.getByTestId('syllabus-summary')).toContainText('3 of 6 topics covered');

  await page
    .getByTestId('unit-Numbers')
    .getByRole('button', { name: 'Delete', exact: true })
    .first()
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Lesson plans point at this unit')).toBeVisible();
});
