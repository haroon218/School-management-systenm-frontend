import { type Page, expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

test('create a club, add members and mark one as left', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/activities');
  await expect(page.getByRole('heading', { name: 'Activities', level: 1 })).toBeVisible();
  await expect(page.getByTestId('activity-Football')).toContainText('Bilal Ahmed');

  await page.getByRole('button', { name: 'New activity' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Debating');
  await drawer.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Academic' });
  const who = drawer.getByRole('combobox', { name: 'In charge' });
  await who.fill('sana');
  await expect(page.getByRole('option', { name: /Sana Iqbal/ })).toHaveCount(1);
  await who.press('ArrowDown');
  await who.press('Enter');
  await drawer.getByRole('button', { name: 'Add day' }).click();
  await drawer.getByRole('textbox', { name: 'Capacity' }).fill('2');
  await drawer.getByRole('textbox', { name: 'Fee' }).fill('500');
  await drawer.getByRole('button', { name: 'Create activity' }).click();

  await expect(page.getByRole('heading', { name: 'Debating', level: 1 })).toBeVisible();
  await expect(page.getByTestId('activity-incharge')).toHaveText('Sana Iqbal');
  await expect(page.getByTestId('activity-schedule')).toHaveText('Mon 15:00–16:00');

  await page.getByRole('button', { name: 'Add members' }).click();
  const join = page.getByRole('dialog');
  const student = join.getByRole('combobox', { name: 'Student' });
  for (const [q, name] of [
    ['noor', 'Noor Malik'],
    ['hamza', 'Hamza Qureshi'],
  ]) {
    await student.fill(q);
    await expect(page.getByRole('option', { name: new RegExp(name) })).toHaveCount(1);
    await student.press('ArrowDown');
    await student.press('Enter');
    await expect(join.getByTestId('pick-' + name)).toBeVisible();
  }
  await join.getByRole('button', { name: 'Add members' }).click();
  await expect(page.getByTestId('member-Noor Malik')).toBeVisible();
  await expect(page.getByTestId('activity-count')).toHaveText('2 of 2');
  await expect(page.getByRole('button', { name: 'Add members' })).toBeDisabled();

  await page.getByRole('button', { name: 'Mark Noor Malik as left' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as left' }).click();
  await expect(page.getByTestId('member-Noor Malik')).toHaveCount(0);
  await expect(page.getByTestId('activity-count')).toHaveText('1 of 2');
  await page.getByRole('checkbox', { name: 'Show former' }).check();
  await expect(page.getByTestId('member-Noor Malik')).toContainText('Left');
});

test('a family sees the clubs their child has joined', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/activities/my');
  await expect(page.getByRole('heading', { name: 'Activities', level: 1 })).toBeVisible();
  await expect(page.getByTestId('my-activity-Football')).toContainText('Captain');
  await expect(page.getByTestId('my-activity-Robotics')).toHaveCount(0);
});
