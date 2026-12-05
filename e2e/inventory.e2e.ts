import { type Page, expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

/** Client-side navigation (a page.goto would end the in-memory demo session). */
async function navigate(page: Page, url: string): Promise<void> {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, url);
}

async function pickItem(page: Page, line: number, name: string): Promise<void> {
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: `Item ${line}` }).fill(name);
  await page
    .getByRole('option', { name: new RegExp(name) })
    .first()
    .click();
}

test('items, receiving and issuing stock, and the stock card', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/inventory');
  await expect(page.getByRole('heading', { name: 'Inventory', level: 1 })).toBeVisible();
  await expect(page.getByTestId('item-Chalk box')).toContainText('16 box');
  await expect(page.getByTestId('item-A4 paper')).toContainText('Low');

  // Only what's running low.
  await page.getByRole('checkbox', { name: 'Running low' }).check();
  await expect(page.getByTestId('item-Chalk box')).toHaveCount(0);
  await expect(page.getByTestId('item-A4 paper')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Running low' }).uncheck();

  // Receive 12 reams of paper.
  await page.getByRole('button', { name: 'Receive stock' }).click();
  const recv = page.getByRole('dialog');
  await recv.getByRole('combobox', { name: 'Store' }).selectOption({ label: 'Main store' });
  await pickItem(page, 1, 'A4 paper');
  await recv.getByRole('textbox', { name: 'Quantity 1' }).fill('12');
  await recv.getByRole('textbox', { name: 'Unit cost 1' }).fill('1300');
  await recv.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByTestId('item-A4 paper')).toContainText('20 ream');
  await expect(page.getByTestId('item-A4 paper')).not.toContainText('Low');

  // Issue chalk: too much is refused, then a fair amount to a class.
  await page.getByRole('link', { name: 'Chalk box' }).click();
  await expect(page.getByRole('heading', { name: 'Chalk box', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Issue' }).click();
  const issue = page.getByRole('dialog');
  await issue.getByRole('combobox', { name: 'Store' }).selectOption({ label: 'Main store' });
  await issue
    .getByRole('textbox', { name: 'Or to a class, department or person' })
    .fill('Class 5 A');
  await issue.getByRole('textbox', { name: 'Quantity 1' }).fill('40');
  await issue.getByRole('button', { name: 'Save entry' }).click();
  await expect(issue.getByRole('alert')).toContainText('enough stock');
  await issue.getByRole('textbox', { name: 'Quantity 1' }).fill('6');
  await issue.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByTestId('item-qty')).toContainText('10 box');
  await expect(page.getByTestId('balance-Main store')).toContainText('10 box');
  await expect(page.getByRole('cell', { name: /Class 5 A/ })).toBeVisible();

  // The entries list shows the new entry and its lines.
  await page.getByRole('link', { name: 'Items' }).first().click();
  await page.getByRole('link', { name: 'Stock entries' }).click();
  await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('issue');
  const row = page.locator('[data-testid^="entry-STK-"]').filter({ hasText: 'Class 5 A' });
  await row.getByRole('button').click();
  await expect(row.getByTestId('entry-lines')).toContainText('Chalk box');
});

test('stores and setup', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/inventory/setup');
  await expect(page.getByTestId('category-Stationery')).toContainText('2 items');
  await page.getByRole('button', { name: 'Add category' }).click();
  const cat = page.getByRole('dialog');
  await cat.getByRole('textbox', { name: 'Name' }).fill('Sports');
  await cat.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('category-Sports')).toContainText('0 items');
  await page.getByRole('button', { name: 'Delete Sports' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('category-Sports')).toHaveCount(0);

  await page.getByRole('link', { name: 'Stores' }).click();
  await expect(page.getByTestId('store-Main store')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Main store' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('stock history')).toBeVisible();
});

test('raise a purchase order, receive part of it and close it short', async ({ page }) => {
  await loginDemo(page);
  await navigate(page, '/inventory/purchase-orders');
  await expect(page.getByTestId('po-PO-00001')).toContainText('Ordered');

  // A new order for test tubes, placed straight away.
  await page.getByRole('button', { name: 'New order' }).click();
  const po = page.getByRole('dialog');
  await po.getByRole('combobox', { name: 'Vendor' }).selectOption({ label: 'Stationers Ltd' });
  await po.getByRole('combobox', { name: 'Deliver to' }).selectOption({ label: 'Science lab' });
  await po.getByRole('combobox', { name: 'Item 1' }).fill('Test tubes');
  await page
    .getByRole('option', { name: /Test tubes/ })
    .first()
    .click();
  await po.getByRole('textbox', { name: 'Quantity 1' }).fill('40');
  await po.getByRole('textbox', { name: 'Unit cost 1' }).fill('85');
  await expect(po.getByTestId('po-total')).toContainText('3,400');
  await po.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: /PO-00003 · Stationers Ltd/ })).toBeVisible();
  await expect(page.getByTestId('po-status')).toHaveText('Ordered');

  // 25 arrive; more than is to come is refused.
  await page.getByRole('button', { name: 'Receive goods' }).click();
  const rc = page.getByRole('dialog');
  await rc.getByRole('textbox', { name: 'Test tubes received' }).fill('50');
  await rc.getByRole('button', { name: 'Receive' }).click();
  await expect(rc.getByRole('alert')).toContainText('Only 40');
  await rc.getByRole('textbox', { name: 'Test tubes received' }).fill('25');
  await rc.getByRole('textbox', { name: 'Delivery note' }).fill('DN-501');
  await rc.getByRole('button', { name: 'Receive' }).click();
  await expect(page.getByTestId('po-status')).toHaveText('Part received');
  await expect(page.getByTestId('po-line-Test tubes')).toContainText('15');
  await expect(page.locator('[data-testid^="receipt-STK-"]')).toContainText('Awaiting approval');

  // The rest isn't coming.
  await page.getByRole('button', { name: 'Close short' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close order' }).click();
  await expect(page.getByTestId('po-status')).toHaveText('Closed short');

  // The stock is in the lab.
  await navigate(page, '/inventory');
  await expect(page.getByTestId('item-Test tubes')).toContainText('75 pcs');
});
