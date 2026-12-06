import { type Page, expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

async function openTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Library' })
    .getByRole('link', { name, exact: true })
    .click();
}

test('run the library desk: return, lend, catalog, fines and reservations', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Library');
  await expect(page.getByRole('heading', { name: 'Circulation desk', level: 1 })).toBeVisible();

  // An overdue book comes back: the fine goes on the student's fee account.
  await page
    .getByRole('textbox', { name: 'Accession number or barcode to return' })
    .fill('ACC-00001');
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  const last = page.getByTestId('last-return');
  await expect(last).toContainText('Back from Ali Raza');
  await expect(last).toContainText('on fee account');

  // Lend Sara a book.
  await page.getByRole('searchbox', { name: 'Find a borrower' }).fill('sara');
  await page.getByRole('button', { name: /Sara Khan/ }).click();
  await expect(page.getByTestId('borrower-name')).toHaveText('Sara Khan');
  await page.getByRole('textbox', { name: 'Lend a book' }).fill('ACC-00005');
  await page.getByRole('button', { name: 'Issue', exact: true }).click();
  await expect(page.getByText('Book issued')).toBeVisible();
  await expect(page.getByTestId('loan-ACC-00005')).toContainText('Oxford School Atlas');

  // Catalog: add a title with two copies, then find a lent copy.
  await openTab(page, 'Catalog');
  await page.getByRole('button', { name: 'Add book' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Title' }).fill('The Secret Garden');
  await drawer.getByRole('textbox', { name: 'Authors' }).fill('Frances Hodgson Burnett');
  await drawer.getByRole('spinbutton', { name: 'Copies' }).fill('2');
  await drawer.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByRole('heading', { name: 'The Secret Garden', level: 1 })).toBeVisible();
  await expect(page.getByTestId('copy-ACC-00013')).toContainText('On shelf');
  await openTab(page, 'Catalog');
  await page.getByRole('searchbox', { name: 'Search the catalog' }).fill('hobbit');
  await expect(page.getByTestId('book-The Hobbit')).toContainText('0 of 1 on shelf');
  await page.getByRole('link', { name: 'The Hobbit' }).click();
  await expect(page.getByTestId('copy-ACC-00003')).toContainText('Issued');

  // Fines to collect at the desk.
  await openTab(page, 'Loans');
  await page.getByRole('tab', { name: 'Fines due' }).click();
  const fine = page.getByTestId('row-ACC-00004');
  await expect(fine).toContainText('Hamza Iqbal');
  await fine.getByRole('button', { name: 'Collect' }).click();
  await expect(page.getByText('Fine collected')).toBeVisible();
  await expect(page.getByTestId('row-ACC-00004')).toHaveCount(0);

  // Sara is waiting for The Hobbit.
  await openTab(page, 'Reservations');
  await expect(page.getByTestId('res-Sara Khan')).toContainText('Waiting · #1');
});

test('a family sees their child’s library books and reservations', async ({ page }) => {
  await loginDemo(page);
  await page.evaluate(() => {
    history.pushState({}, '', '/library/my');
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  });
  await expect(page.getByRole('heading', { name: 'Library', level: 1 })).toBeVisible();
  await expect(page.getByTestId('my-loan-ACC-00001')).toContainText('Charlotte’s Web');
  await expect(page.getByTestId('my-loan-ACC-00001')).toContainText('overdue');
  await page.getByRole('combobox', { name: 'Child' }).selectOption({ label: 'Sara Khan' });
  await expect(page.getByTestId('my-reservation')).toContainText('The Hobbit');
  await expect(page.getByTestId('my-reservation')).toContainText('Number 1 in the queue');
  await expect(page.getByText('No library books at home.')).toBeVisible();
});
