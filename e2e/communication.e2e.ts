import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('compose and publish a notice, then check its read receipts', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Communication');
  await expect(page.getByRole('heading', { name: 'Communication', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sports day on Friday' })).toBeVisible();

  await page.getByRole('button', { name: 'New notice' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Publish' }).click();
  const alert = drawer.getByRole('alert');
  await expect(alert.getByText('Give the notice a title.')).toBeVisible();
  await expect(alert.getByText('Choose who the notice is for.')).toBeVisible();

  await drawer.getByRole('textbox', { name: 'Title' }).fill('Science fair next week');
  await drawer
    .getByRole('textbox', { name: 'Message' })
    .fill('Class 1 and 2 projects are due on Monday.');
  await drawer.getByRole('checkbox', { name: 'Class 1' }).check();
  await drawer.getByRole('button', { name: 'Class 2 section A' }).click();
  await expect(drawer.getByText(/Reaches \d+ people/)).toBeVisible();
  await drawer.getByRole('checkbox', { name: 'Email' }).check();
  await drawer.getByRole('switch', { name: 'Ask for acknowledgement' }).click();
  await drawer.getByRole('button', { name: 'Publish' }).click();

  await expect(
    page.getByRole('heading', { name: 'Science fair next week', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
  await expect(page.getByText('Class 1 parents · Class 2 A parents')).toBeVisible();
  await expect(page.getByRole('tab', { name: /Not acknowledged/ })).toBeVisible();
  await expect(page.getByRole('table').getByRole('row')).not.toHaveCount(1);

  await page.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Archived', { exact: true })).toBeVisible();
});

test('edit a template and read my notices from the bell', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Communication');
  await page
    .getByRole('navigation', { name: 'Communication' })
    .getByRole('link', { name: 'Templates' })
    .click();
  await page.getByRole('button', { name: 'Edit Student absent SMS' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Message' }).fill('{{student.name}} absent on {{dat}}');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByText('Unknown variable: dat.')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Message' }).fill('{{student.name}} was absent on ');
  await drawer.getByRole('button', { name: '{{date}}' }).click();
  await expect(drawer.getByText('Hamza Khan was absent on Fri, 4 Dec 2026')).toBeVisible();
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Customised')).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Communication' })
    .getByRole('link', { name: 'Delivery log' })
    .click();
  await expect(page.getByRole('heading', { name: 'Delivery log', level: 1 })).toBeVisible();
  await expect(page.getByText('Number not reachable (gateway 21)').first()).toBeVisible();

  await page.getByRole('button', { name: /Notifications, 2 unread/ }).click();
  await page.getByRole('menuitem', { name: /Sports day on Friday/ }).click();
  await expect(page.getByRole('heading', { name: 'My notices', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: "I've read this" }).click();
  await expect(page.getByText(/You acknowledged this on/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Notifications, 1 unread/ })).toBeVisible();
});
