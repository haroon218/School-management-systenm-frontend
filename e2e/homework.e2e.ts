import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('set homework, review the class, and hand work in as a family', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Learning');
  await expect(page.getByRole('heading', { name: 'Homework', level: 1 })).toBeVisible();
  await expect(page.getByTestId('hw-Fractions worksheet')).toContainText('1 of 3 in');

  // Set homework with a handout and publish it.
  await page.getByRole('button', { name: 'Set homework' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Publish' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Choose a section and subject');
  await drawer.getByRole('combobox', { name: 'Section' }).selectOption({ label: 'Grade 5 A' });
  await drawer.getByRole('combobox', { name: 'Subject' }).selectOption({ label: 'Mathematics' });
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Times tables');
  const d = new Date(Date.now() + 3 * 86_400_000);
  await drawer
    .getByRole('textbox', { name: 'Due date' })
    .fill(
      `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`,
    );
  await drawer.getByRole('textbox', { name: 'Out of' }).fill('10');
  await drawer.locator('input[type=file]').setInputFiles({
    name: 'tables.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 demo'),
  });
  await expect(drawer.getByText('tables.pdf')).toBeVisible();
  await drawer.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Homework published')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Times tables', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'tables.pdf' })).toBeVisible();
  await expect(page.getByTestId('hw-counts')).toContainText('0 of 3 handed in');

  // Record a paper copy, then grade it.
  const hamza = page.getByTestId('row-Hamza Iqbal');
  await hamza.getByRole('button', { name: 'Review' }).click();
  let review = page.getByRole('dialog');
  await review.getByRole('button', { name: 'Record paper copy' }).click();
  await expect(hamza).toContainText('Handed in');
  await hamza.getByRole('button', { name: 'Review' }).click();
  review = page.getByRole('dialog');
  await review.getByRole('textbox', { name: /Marks/ }).fill('12');
  await review.getByRole('button', { name: 'Save grade' }).click();
  await expect(review.getByRole('alert')).toContainText('more than 10');
  await review.getByRole('textbox', { name: /Marks/ }).fill('8');
  await review.getByRole('textbox', { name: 'Feedback' }).fill('Well done');
  await review.getByRole('button', { name: 'Save grade' }).click();
  await expect(hamza).toContainText('8/10');
  await expect(page.getByTestId('hw-counts')).toContainText('1 of 3 handed in · 1 graded');

  // The family portal: Ali's homework, hand in an answer.
  await navigate(page, '/learning/my');
  await expect(page.getByRole('heading', { name: 'My children’s homework' })).toBeVisible();
  await expect(page.getByTestId('my-Book report: Charlotte’s Web')).toContainText('16/20');
  await page.getByTestId('my-Times tables').click();
  const mine = page.getByRole('dialog');
  await mine.getByRole('button', { name: 'Hand in' }).click();
  await expect(mine.getByRole('alert')).toContainText('Write an answer or attach a file');
  await mine.getByRole('textbox', { name: 'Answer' }).fill('All tables up to 12 done.');
  await mine.getByRole('button', { name: 'Hand in' }).click();
  await expect(page.getByText('Work handed in')).toBeVisible();
  await expect(page.getByTestId('my-Times tables')).toContainText('Handed in');
});
