import { type Page, expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('plan an event, add a section, chase consent and record spending', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/events');
  await expect(page.getByRole('heading', { name: 'Events', level: 1 })).toBeVisible();
  await expect(page.getByTestId('event-Science museum trip')).toContainText('1 consent waiting');

  await page.getByRole('button', { name: 'New event' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Science fair');
  await drawer.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Competition' });
  await drawer.getByLabel('Starts').fill('2030-03-10T09:00');
  await drawer.getByLabel('Ends').fill('2030-03-10T13:00');
  await drawer.getByRole('textbox', { name: 'Budget' }).fill('1000');
  await drawer.getByRole('checkbox', { name: 'Families must give consent' }).check();
  await drawer.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByRole('heading', { name: 'Science fair', level: 1 })).toBeVisible();
  await expect(page.getByTestId('event-status')).toHaveText('Planned');

  // Add a whole section; everyone starts waiting for consent.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const add = page.getByRole('dialog');
  await add.getByRole('checkbox', { name: 'Class 1 A' }).check();
  await add.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('person-Ahmed Khan')).toContainText('Waiting');
  await expect(page.getByTestId('person-Noor Malik')).toBeVisible();

  await page.getByRole('button', { name: 'Ask families' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ask families' }).click();
  await expect(page.getByRole('button', { name: 'Remind families' })).toBeVisible();

  // A paper slip from Noor's family.
  await page.getByRole('button', { name: 'Record consent for Noor Malik' }).click();
  const slip = page.getByRole('dialog');
  await slip.getByRole('radio', { name: 'Give consent' }).check();
  await slip.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('person-Noor Malik')).toContainText('Given');
  await expect(page.getByTestId('consent-card')).toContainText('1 / 2');

  // Spending over the budget is flagged.
  await page.getByRole('tab', { name: 'Budget' }).click();
  await page.getByRole('button', { name: 'Record spending' }).click();
  const spend = page.getByRole('dialog');
  await spend.getByRole('textbox', { name: 'What for' }).fill('Trophies');
  await spend.getByRole('textbox', { name: 'Amount' }).fill('1500');
  await spend.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('expense-Trophies')).toBeVisible();
  await expect(page.getByTestId('spent-card')).toContainText('1,500');

  await page.getByRole('button', { name: 'Mark completed' }).click();
  await expect(page.getByTestId('event-status')).toHaveText('Completed');
});

test('a family gives consent and sees the photos', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/events/my');
  await expect(page.getByRole('heading', { name: 'Events', level: 1 })).toBeVisible();
  const trip = page.getByTestId('my-event-Science museum trip');
  await expect(trip.getByTestId('my-consent')).toHaveText('Waiting for you');
  await trip.getByRole('button', { name: 'Answer' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('radio', { name: 'Give consent' }).check();
  await drawer.getByRole('textbox', { name: 'Note' }).fill('Picked up at 4 pm.');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(trip.getByTestId('my-consent')).toHaveText('Given');

  const sports = page.getByTestId('my-event-Annual sports day');
  await sports.getByRole('button', { name: 'See 1 photo' }).click();
  await expect(sports.getByRole('img', { name: 'Opening march' })).toBeVisible();
});
