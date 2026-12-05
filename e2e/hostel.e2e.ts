import { type Page, expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('set up rooms, place a boarder in a bed and check one out', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/hostel');
  await expect(page.getByRole('heading', { name: 'Hostel', level: 1 })).toBeVisible();
  await expect(page.getByTestId('hostel-Iqbal House')).toContainText('9 beds taken');

  await page.getByTestId('hostel-Iqbal House').click();
  await expect(page.getByRole('heading', { name: 'Iqbal House', level: 1 })).toBeVisible();

  // A new room, then a student in its first bed.
  await page.getByRole('button', { name: 'Add room' }).first().click();
  const room = page.getByRole('dialog');
  await room.getByRole('textbox', { name: 'Room number' }).fill('103');
  await room.getByRole('textbox', { name: 'Floor' }).fill('Ground');
  await room.getByRole('spinbutton', { name: 'Beds' }).fill('2');
  await room.getByRole('textbox', { name: 'Monthly fee' }).fill('7000');
  await room.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('room-103')).toContainText('2 free');

  await page.getByTestId('room-102').click();
  await page.getByRole('button', { name: 'Place a student in bed 2' }).click();
  const place = page.getByRole('dialog');
  const student = place.getByRole('combobox', { name: 'Student' });
  await student.fill('Noor');
  await expect(page.getByRole('option', { name: /Noor Malik/ })).toHaveCount(1);
  await student.press('ArrowDown');
  await student.press('Enter');
  await place.getByRole('button', { name: 'Place' }).click();
  // Noor is a girl; Iqbal House takes boys.
  await expect(place.getByRole('alert')).toContainText('boys, girls or staff');
  await student.fill('Hamza');
  await expect(page.getByRole('option', { name: /Hamza Qureshi/ })).toHaveCount(1);
  await student.press('ArrowDown');
  await student.press('Enter');
  await place.getByRole('button', { name: 'Place' }).click();
  await expect(place.getByRole('alert')).toContainText('already has a hostel bed');
  await place.getByRole('button', { name: 'Cancel' }).click();

  // Check Hamza out of 101.
  await page.getByTestId('room-101').click();
  await expect(page.getByTestId('bed-2')).toContainText('Hamza Qureshi');
  await page.getByRole('button', { name: 'Check out Hamza Qureshi' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Check out' }).click();
  await expect(page.getByText('Checked out')).toBeVisible();

  // Residents: move Ahmed to room 103.
  await navigate(page, '/hostel/residents');
  await expect(page.getByTestId('resident-Ahmed Khan')).toContainText('101');
  await page.getByRole('button', { name: 'Move Ahmed Khan' }).click();
  const move = page.getByRole('dialog');
  const opt = await move.locator('option', { hasText: 'Room 103' }).textContent();
  await move.getByRole('combobox', { name: 'Room' }).selectOption({ label: opt!.trim() });
  await move.getByRole('button', { name: 'Move' }).click();
  await page.getByRole('checkbox', { name: 'Staying today' }).uncheck();
  await expect(page.getByTestId('resident-Ahmed Khan').filter({ hasText: '103' })).toContainText(
    'Upcoming',
  );
});

test('a family sees where their child stays', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/hostel/my');
  await expect(page.getByRole('heading', { name: 'Hostel', level: 1 })).toBeVisible();
  const stay = page.getByTestId('my-stay-Iqbal House');
  await expect(stay).toContainText('101');
  await expect(stay).toContainText('Bilal Ahmed');
});
