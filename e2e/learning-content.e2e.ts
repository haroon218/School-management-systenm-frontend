import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Learning' })
    .getByRole('link', { name, exact: true })
    .click();
}

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('study materials and building a quiz', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Learning');

  // Materials: read a note, add a link.
  await openTab(page, 'Materials');
  await expect(page.getByRole('heading', { name: 'Study materials', level: 1 })).toBeVisible();
  await page.getByTestId('mat-Fractions explained').getByRole('button', { name: 'Open' }).click();
  await expect(page.getByTestId('note-body')).toContainText('numerator');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add material' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Class' }).selectOption({ label: 'Grade 5' });
  await drawer.getByRole('combobox', { name: 'Subject' }).selectOption({ label: 'Mathematics' });
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Fractions video');
  await drawer.getByRole('combobox', { name: 'Type' }).selectOption('link');
  await drawer.getByRole('textbox', { name: 'Link' }).fill('example.com');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('alert')).toContainText('http');
  await drawer.getByRole('textbox', { name: 'Link' }).fill('https://example.com/fractions');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Material added')).toBeVisible();
  await expect(page.getByTestId('mat-Fractions video')).toContainText('Link');

  // Quizzes: build one with a true/false question and publish it.
  await openTab(page, 'Quizzes');
  await page.getByRole('button', { name: 'New quiz' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Section' }).selectOption({ label: 'Grade 5 A' });
  await drawer.getByRole('combobox', { name: 'Subject' }).selectOption({ label: 'Science' });
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Living things');
  await drawer.getByRole('textbox', { name: 'Time limit (minutes)' }).fill('10');
  await drawer.getByRole('button', { name: 'Publish' }).click();
  await expect(drawer.getByRole('alert')).toContainText('at least one question');
  await drawer.getByRole('button', { name: 'True or false' }).click();
  await drawer.getByRole('textbox', { name: 'Question 1' }).fill('Plants need sunlight.');
  await drawer.getByRole('button', { name: 'Short answer' }).click();
  await drawer.getByRole('textbox', { name: 'Question 2' }).fill('What gas do we breathe in?');
  await drawer.getByRole('textbox', { name: 'Accepted answers' }).fill('oxygen\nO2');
  await expect(drawer.getByTestId('qz-total')).toHaveText('2 marks');
  await drawer.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Quiz published')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Living things', level: 1 })).toBeVisible();
  await expect(page.getByTestId('quiz-limits')).toContainText('10 minutes');
  await expect(page.getByTestId('quiz-taken')).toContainText('0 of 3 taken');

  // Results of the seeded quiz, with the marking.
  await page.getByRole('link', { name: 'Quizzes', exact: true }).first().click();
  await page.getByTestId('quiz-Fractions check').click();
  const sara = page.getByTestId('res-Sara Khan');
  await expect(sara).toContainText('4/5');
  await sara.getByRole('button', { name: 'Answers' }).click();
  await expect(page.getByRole('dialog').getByTestId('rq-1')).toContainText('Correct answer: False');
});

test('a family takes a quiz and reviews a closed one', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/learning/my/quizzes');
  await expect(page.getByRole('heading', { name: 'Quizzes', level: 1 })).toBeVisible();
  await expect(page.getByTestId('my-quiz-Spelling test')).toContainText('2/4');

  await page.getByTestId('my-quiz-Fractions check').click();
  await expect(page.getByTestId('quiz-state')).toHaveText('Open');
  await page.getByRole('button', { name: 'Start quiz' }).click();
  await expect(page.getByTestId('timer')).toBeVisible();
  const q1 = page.getByRole('group', { name: 'Question 1' });
  await q1.getByLabel('3/4').check();
  await page.getByRole('group', { name: 'Question 2' }).getByLabel('False').check();
  await page.getByRole('textbox', { name: 'Answer to question 3' }).fill(' Numerator ');
  await expect(page.getByTestId('save-state')).toHaveText('All answers saved');
  await page.getByRole('button', { name: 'Submit answers' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.getByText('Score: 5/5')).toBeVisible();
  await expect(page.getByTestId('attempt-1')).toContainText('5/5');
  await expect(page.getByText('The answers are shown once the quiz closes.')).toBeVisible();

  // A closed quiz shows the marking.
  await page.getByRole('link', { name: 'Quizzes' }).first().click();
  await page.getByTestId('my-quiz-Spelling test').click();
  await expect(page.getByTestId('quiz-state')).toHaveText('Closed');
  await expect(page.getByTestId('rq-0')).toContainText('Correct answer: necessary, separate');
});
