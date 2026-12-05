import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('report an incident, act on it, tell the family and resolve it', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Behaviour');
  await expect(page.getByRole('heading', { name: 'Incidents', level: 1 })).toBeVisible();
  await expect(page.getByTestId('incident-Hamza Qureshi')).toContainText('Fighting');

  await page.getByRole('button', { name: 'Report incident' }).click();
  const drawer = page.getByRole('dialog');
  const who = drawer.getByRole('combobox', { name: 'Student' });
  await who.fill('noor');
  await expect(page.getByRole('option', { name: /Noor Malik/ })).toHaveCount(1);
  await who.press('ArrowDown');
  await who.press('Enter');
  await drawer.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Bullying' });
  await drawer.getByRole('combobox', { name: 'Severity' }).selectOption({ label: 'Major' });
  await drawer.getByRole('textbox', { name: 'What happened' }).fill('Name-calling at lunch.');
  await drawer.getByRole('button', { name: 'Report incident' }).click();
  await expect(page.getByRole('heading', { name: 'Noor Malik', level: 1 })).toBeVisible();
  await expect(page.getByTestId('incident-status')).toHaveText('Open');

  // A suspension needs both dates.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const act = page.getByRole('dialog');
  await act.getByRole('combobox', { name: 'Action' }).selectOption({ label: 'Parent meeting' });
  await act.getByRole('textbox', { name: 'Details' }).fill('Monday 9am with the principal');
  await act.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByTestId('action-parent_meeting')).toContainText('Monday 9am');

  await page.getByRole('button', { name: 'Tell the family' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tell the family' }).click();
  await expect(page.getByTestId('incident-told')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete incident' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Resolve' }).click();
  const res = page.getByRole('dialog');
  await res.getByRole('textbox', { name: 'How was it resolved?' }).fill('Apologised in person.');
  await res.getByRole('button', { name: 'Resolve' }).click();
  await expect(page.getByTestId('incident-status')).toHaveText('Resolved');
  await expect(page.getByText('Apologised in person.')).toBeVisible();
});

test('give points to a group; a family sees points and shared incidents', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/behaviour/points');
  await expect(page.getByRole('heading', { name: 'Behaviour points', level: 1 })).toBeVisible();
  await expect(page.getByTestId('board-Ahmed Khan')).toContainText('+1');

  await page.getByRole('button', { name: 'Give points', exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('radio', { name: '+2' }).click();
  await drawer.getByRole('textbox', { name: 'Reason' }).fill('Class assembly');
  await drawer.getByRole('button', { name: 'Select all' }).click();
  await drawer.getByRole('button', { name: 'Give points' }).click();
  await expect(page.getByTestId('board-Ahmed Khan')).toContainText('+3');
  await expect(page.getByTestId('log-Class assembly').first()).toBeVisible();

  await navigate(page, '/behaviour/my');
  await expect(page.getByRole('heading', { name: 'Behaviour', level: 1 })).toBeVisible();
  await expect(page.getByText('Class assembly').first()).toBeVisible();
  await expect(page.getByTestId('my-incident-devices')).toContainText('Phone kept in the office');
});
