import { expect, test } from '@playwright/test';

/** Campus in the demo: the school bus, library books and store purchases. */
test('demo family: transport, library and store', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();

  // Transport: route, stop, crew and a missed morning pickup.
  await page.locator('m-home-page a', { hasText: 'Transport' }).click();
  await expect(page.getByTestId('ride')).toContainText('Route 2 — Model Town');
  await expect(page.getByTestId('ride')).toContainText('07:10');
  await expect(page.getByRole('link', { name: 'Call Muhammad Aslam' })).toHaveAttribute(
    'href',
    'tel:+92 300 1234567',
  );
  await expect(page.locator('m-transport-page').getByText('AM missed')).toHaveCount(1);
  // Ayesha doesn't ride a bus.
  const kids = page.locator('m-transport-page m-child-switcher button');
  await kids.filter({ hasText: 'Ayesha' }).click();
  await expect(page.getByText('No school transport')).toBeVisible();
  await kids.filter({ hasText: 'Ahmed' }).click();
  await expect(page.getByTestId('ride')).toBeVisible();
  await page.locator('m-transport-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-transport-page')).toHaveCount(0);

  // Library: one book late, a reservation ready to collect.
  await page.locator('m-home-page a', { hasText: 'Library' }).click();
  await expect(page.getByTestId('lib-late')).toHaveText('1');
  await expect(page.getByTestId('loan-Oxford Phonics Reader 3')).toContainText('2 days late');
  await expect(page.getByTestId('hold-Matilda')).toContainText('Ready to collect');
  await expect(page.getByText('fine added to the fee invoice')).toBeVisible();

  // Store purchases from the Fees tab, for both children.
  await page.getByRole('tab', { name: 'Fees' }).click();
  await page.getByTestId('store-link').click();
  await expect(page.getByTestId('sale-SAL-00042')).toContainText('Added to INV-00161');
  await expect(page.getByTestId('sale-SAL-00031')).toContainText('Ayesha Khan');
});

/** Events with consent and photos, the health record and behaviour points. */
test('demo family: events, health and behaviour', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await page.locator('m-child-switcher button:visible', { hasText: 'Ahmed' }).click();

  // Give consent for the museum trip, with a note.
  await page.locator('m-home-page a', { hasText: 'Events' }).click();
  const trip = page.getByTestId('event-Trip to the Science Museum');
  await expect(trip).toContainText('Consent needed');
  await trip.click();
  await page.getByRole('button', { name: /Yes, Ahmed can take part/ }).click();
  await page.locator('ion-alert textarea').fill('Has a packed lunch');
  await page.locator('ion-alert').getByRole('button', { name: 'Give consent' }).click();
  await expect(page.getByTestId('consent')).toContainText('Consent given');
  await expect(page.getByTestId('consent')).toContainText('Has a packed lunch');
  await page.locator('m-event-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-event-page')).toHaveCount(0);
  await expect(trip).toContainText('Consent given');

  // A past event's photos.
  await page.getByTestId('event-Art Week Exhibition').click();
  await expect(page.getByTestId('photo')).toHaveCount(4);
  await page.locator('m-event-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-event-page')).toHaveCount(0);
  await page.locator('m-events-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-events-page')).toHaveCount(0);

  // Health: blood group, allergies and a visit to the infirmary.
  await page.locator('m-home-page a', { hasText: 'Health' }).click();
  await expect(page.getByTestId('blood-group')).toContainText('B+');
  await expect(page.getByTestId('allergies')).toContainText('Peanuts');
  await expect(page.getByTestId('visit-iv-2')).toContainText('Sent home');
  await expect(page.getByTestId('visit-iv-2')).toContainText('38.1 °C');
  await page.locator('m-health-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-health-page')).toHaveCount(0);

  // Behaviour: net points and a resolved incident.
  await page.locator('m-home-page a', { hasText: 'Behaviour' }).click();
  await expect(page.getByTestId('net-points')).toHaveText('+10');
  await expect(page.getByTestId('incident-in-1')).toContainText('Resolved');
});
