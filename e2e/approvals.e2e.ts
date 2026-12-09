import { expect, type Page, test } from '@playwright/test';
import { loginDemo, openPage, openSection } from './helpers';

const openTab = (page: Page, name: string) => openPage(page, 'Approvals', name);

test('decide approvals from the inbox', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Approvals');
  await expect(page.getByRole('heading', { name: 'Approvals', level: 1 })).toBeVisible();

  // A multi-step request moves to the next step.
  const bill = 'Bill BIL-00042 · City Furniture';
  await page.getByRole('button', { name: `Approve ${bill}` }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('City Furniture');
  await drawer.getByRole('button', { name: 'Approve step' }).click();
  await expect(page.getByText('Step approved')).toBeVisible();
  await expect(page.getByRole('button', { name: `Approve ${bill}` })).toHaveCount(0);

  // Rejecting needs a reason.
  const po = 'PO PO-00017 · Stationery House';
  await page.getByRole('button', { name: `Reject ${po}` }).click();
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(drawer.getByText('Say why it is rejected.')).toBeVisible();
  await drawer.getByRole('textbox', { name: /Why is it rejected/ }).fill('Over budget this term');
  await drawer.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('Rejected', { exact: true })).toBeVisible();

  // Every request, filterable.
  await openTab(page, 'Requests');
  await expect(page.getByRole('heading', { name: /requests/i, level: 1 })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Stationery House' })).toContainText(
    'Rejected',
  );
});

test('add a workflow and delegate approvals', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Approvals');
  await openTab(page, 'Workflows');
  await expect(page.getByText('Staff leave')).toBeVisible();

  await page.getByRole('button', { name: 'Add workflow' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Approves' }).selectOption('journal');
  await drawer.getByRole('textbox', { name: 'Name' }).fill('Large journals');
  await drawer.getByRole('combobox', { name: 'Step 1 approver' }).selectOption('role');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByText('Pick the role.')).toBeVisible();
  await drawer.getByRole('combobox', { name: 'Step 1 role' }).selectOption({ index: 1 });
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Workflow added')).toBeVisible();
  await expect(page.getByText('Large journals')).toBeVisible();

  await openTab(page, 'Delegations');
  await expect(page.getByText('No delegations')).toBeVisible();
  await page.getByRole('button', { name: 'Delegate' }).click();
  await drawer.getByRole('combobox', { name: 'Who approves for you' }).selectOption({ index: 1 });
  await drawer.getByRole('button', { name: 'Delegate' }).click();
  await expect(page.getByText('Delegated', { exact: true })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Sana Malik →' });
  await expect(row).toContainText('Now');
  await row.getByRole('button', { name: /End delegation/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End it' }).click();
  await expect(page.getByText('No delegations')).toBeVisible();
});
