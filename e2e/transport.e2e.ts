import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Transport' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('run transport: routes and stops, riders, boarding, vehicles and crew', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Transport');
  await expect(page.getByRole('heading', { name: 'Transport', level: 1 })).toBeVisible();
  await expect(page.getByTestId('route-Route A — Gulberg')).toContainText('3 / 40');

  // Add a stop to Route B, then assign Bilal to it.
  await page.getByRole('link', { name: 'Route B — DHA' }).click();
  await expect(page.getByRole('heading', { name: 'Route B — DHA', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Add stop' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Stop name' }).fill('Cantt');
  await drawer.getByRole('textbox', { name: 'Pick-up time' }).fill('07:30');
  await drawer.getByRole('textbox', { name: 'Monthly fee' }).fill('2800');
  await drawer.getByRole('button', { name: 'Add stop' }).click();
  await expect(page.getByTestId('stop-Cantt')).toContainText('07:30');

  await page.getByRole('tab', { name: /Riders/ }).click();
  await expect(page.getByTestId('rider-Zara Ahmed')).toBeVisible();
  await page.getByRole('button', { name: 'Assign student' }).click();
  drawer = page.getByRole('dialog');
  // Wait for the drawer to settle (stops loaded) so the picker's list opens in place.
  const stop = drawer.getByRole('combobox', { name: 'Stop' });
  await expect(stop).toBeEnabled();
  await stop.selectOption({ index: 3 });
  await expect(stop.locator('option:checked')).toContainText('Cantt');
  await drawer.getByRole('combobox', { name: 'Student' }).fill('bil');
  await page.getByRole('option', { name: /Bilal Hassan/ }).click();
  await drawer.getByRole('button', { name: 'Assign' }).click();
  await expect(page.getByText('Transport assigned')).toBeVisible();
  await expect(page.getByTestId('rider-Bilal Hassan')).toContainText('Cantt');

  // Boarding (from the route's header): mark today's pick-up on Route A.
  await page.getByRole('link', { name: 'Boarding' }).click();
  await expect(page.getByRole('heading', { name: 'Boarding', level: 1 })).toBeVisible();
  await page.getByRole('combobox', { name: 'Route' }).selectOption({ label: 'Route A — Gulberg' });
  await page.getByRole('button', { name: 'Pick-up' }).click();
  await expect(page.getByTestId('board-Hamza Iqbal')).toBeVisible();
  await page.getByRole('button', { name: 'All boarded' }).click();
  await page
    .getByRole('group', { name: 'Sara Khan' })
    .getByRole('button', { name: 'Absent' })
    .click();
  await page.getByRole('button', { name: 'Save boarding' }).click();
  await expect(page.getByText('2 boarded · 1 absent').first()).toBeVisible();

  // Riders list shows everyone, with Bilal's new ride.
  await openTab(page, 'Riders');
  await expect(page.getByTestId('ride-Bilal Hassan')).toContainText('Route B — DHA');
  await expect(page.getByTestId('ride-Fatima Noor')).toHaveCount(0);

  // Vehicles: expired insurance is flagged; crew shows the expired licence.
  await openTab(page, 'Vehicles');
  await expect(page.getByRole('list', { name: 'Expiry alerts' })).toContainText(
    'Expired 3 days ago',
  );
  await expect(page.getByTestId('vehicle-LEA 1234')).toContainText('Insurance');
  await openTab(page, 'Crew');
  await expect(page.getByTestId('crew-Naveed Akhtar')).toContainText('Expired');
});

test('a family sees their child’s bus, stop and recent trips', async ({ page }) => {
  await loginDemo(page);
  await page.evaluate(() => {
    history.pushState({}, '', '/transport/my');
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  });
  await expect(page.getByRole('heading', { name: 'Transport', level: 1 })).toBeVisible();
  await expect(page.getByTestId('my-ride')).toContainText('Route A — Gulberg');
  await expect(page.getByTestId('my-ride')).toContainText('Driver');
  await expect(page.getByText('On the bus')).toBeVisible();
  await page.getByRole('combobox', { name: 'Child' }).selectOption({ label: 'Sara Khan' });
  await expect(page.getByText('Not on the bus')).toBeVisible();
});
