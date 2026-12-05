import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('log a complaint, assign it and resolve it', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Front office');
  await page
    .getByRole('navigation', { name: 'Front office' })
    .getByRole('link', { name: 'Complaints', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Complaints', level: 1 })).toBeVisible();
  await expect(page.getByTestId('complaint-CMP-00001')).toContainText('Bus late in the mornings');

  // A parent phones in a complaint.
  await page.getByRole('button', { name: 'Log complaint' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Made by' }).fill('Mr. Butt');
  await drawer.getByRole('combobox', { name: 'Received by' }).selectOption({ label: 'Phone' });
  await drawer.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Fees' });
  await drawer.getByRole('textbox', { name: 'Subject' }).fill('Charged twice for October');
  await drawer
    .getByRole('textbox', { name: 'What happened' })
    .fill('Two invoices for the same month.');
  await drawer.getByRole('button', { name: 'Log complaint' }).click();
  await expect(
    page.getByRole('heading', { name: 'Charged twice for October', level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId('complaint-status')).toHaveText('Open');

  // Assign it to the accountant.
  await page.getByRole('button', { name: 'Assign' }).click();
  const tri = page.getByRole('dialog');
  await expect(tri.getByRole('heading', { name: 'Assign and prioritise' })).toBeVisible();
  const who = tri.getByRole('combobox', { name: 'Assigned to' });
  await who.fill('farhan');
  await expect(page.getByRole('option', { name: /Farhan Ali/ })).toHaveCount(1);
  await who.press('ArrowDown');
  await who.press('Enter');
  await tri.getByRole('combobox', { name: 'Priority' }).selectOption({ label: 'High' });
  await tri.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('complaint-assignee')).toHaveText('Farhan Ali');

  // An internal note, then resolve.
  await page.getByRole('textbox', { name: 'Add a note' }).fill('Check the October batch.');
  await page.getByRole('checkbox', { name: 'Internal (staff only)' }).check();
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Check the October batch.')).toBeVisible();
  await page.getByRole('button', { name: 'Resolve' }).click();
  const res = page.getByRole('dialog');
  await res
    .getByRole('textbox', { name: 'How was it resolved?' })
    .fill('Second invoice cancelled.');
  await res.getByRole('button', { name: 'Resolve' }).click();
  await expect(page.getByTestId('complaint-status')).toHaveText('Resolved');
  await expect(page.getByText('Resolution: Second invoice cancelled.')).toBeVisible();
});

test('a family follows up a resolved complaint and raises a new one', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/front-office/my');
  await expect(page.getByRole('heading', { name: 'Complaints', level: 1 })).toBeVisible();
  await page.getByTestId('my-Too much weekend homework').click();
  await expect(page.getByTestId('my-status')).toHaveText('Resolved');
  await expect(page.getByText('Check with the class teacher first.')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Your reply' }).fill('Still more than an hour.');
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByTestId('my-status')).toHaveText('In progress');
  await expect(page.getByText('Reopened')).toBeVisible();

  await page.getByRole('link', { name: 'Complaints' }).first().click();
  await page.getByRole('button', { name: 'Raise a complaint' }).first().click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'About' }).selectOption({ label: 'Safety' });
  await drawer.getByRole('textbox', { name: 'Subject' }).fill('Back gate left open');
  await drawer.getByRole('textbox', { name: 'Tell us what happened' }).fill('Open at 2 pm today.');
  await drawer.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Back gate left open', level: 1 })).toBeVisible();
  await expect(page.getByText('Your reference is CMP-00005')).toBeVisible();
});
