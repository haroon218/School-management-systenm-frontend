import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('record an infirmary visit and update a health record', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Health');
  await expect(page.getByRole('heading', { name: 'Infirmary', level: 1 })).toBeVisible();
  await expect(page.getByTestId('visit-Hamza Qureshi')).toContainText('Low sugar');

  // Ahmed comes in wheezing; his allergies show as soon as he's picked.
  await page.getByRole('button', { name: 'Record visit' }).click();
  const drawer = page.getByRole('dialog');
  const who = drawer.getByRole('combobox', { name: 'Student' });
  await who.fill('ahmed');
  await expect(page.getByRole('option', { name: /Ahmed Khan/ })).toHaveCount(1);
  await who.press('ArrowDown');
  await who.press('Enter');
  await expect(drawer.getByTestId('health-alert')).toContainText('Peanuts');
  await drawer.getByRole('textbox', { name: 'Why did they come?' }).fill('Wheezing after PE');
  await drawer.getByRole('textbox', { name: 'Temperature (°C)' }).fill('38.4');
  await drawer.getByRole('combobox', { name: 'Outcome' }).selectOption({ label: 'Sent home' });
  await drawer.getByRole('button', { name: 'Record visit' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Inform a guardian');
  await drawer.getByRole('checkbox', { name: 'A guardian has been informed' }).check();
  await drawer.getByRole('button', { name: 'Record visit' }).click();
  const row = page.getByTestId('visit-Ahmed Khan');
  await expect(row).toContainText('38.4 °C');
  await expect(row).toContainText('Sent home');

  // Open his record and add a vaccination.
  await row.getByRole('link', { name: 'Ahmed Khan' }).click();
  await expect(page.getByRole('heading', { name: 'Ahmed Khan', level: 1 })).toBeVisible();
  await expect(page.getByText('Wheezing after PE')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const vx = page.getByRole('dialog');
  await vx.getByRole('textbox', { name: 'Vaccine' }).fill('Hepatitis B');
  await vx.getByRole('textbox', { name: 'Given on' }).fill('2020-03-01');
  await vx.getByRole('textbox', { name: 'Given on' }).press('Tab');
  await vx.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('vx-Hepatitis B')).toBeVisible();

  // The allergy list includes him.
  await page.getByRole('link', { name: 'Health' }).first().click();
  await page
    .getByRole('navigation', { name: 'Health' })
    .getByRole('link', { name: 'Allergies & conditions' })
    .click();
  await expect(page.getByTestId('alert-Ahmed Khan')).toContainText('Asthma');
});

test('the student profile shows the allergy banner; families see a read-only record', async ({
  page,
}) => {
  await loginDemo(page);
  await navigate(page, '/students/stu-1');
  await expect(page.getByTestId('health-alert')).toContainText('Peanuts');

  await navigate(page, '/health/my');
  await expect(page.getByRole('heading', { name: 'Health', level: 1 })).toBeVisible();
  await expect(page.getByText('Inhaler before sport')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
});
