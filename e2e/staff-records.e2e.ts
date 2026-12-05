import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

/** dd/mm/yyyy for today + n days. */
function day(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

test('contracts, documents and exit on a staff profile', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Staff');
  await page.getByRole('row', { name: /Ayesha Khan/ }).click();
  await expect(page.getByRole('heading', { name: 'Ayesha Khan', level: 1 })).toBeVisible();

  // Contracts: a new open-ended contract closes the running one.
  await page.getByRole('tab', { name: 'Contracts' }).click();
  const contracts = page.getByRole('listitem', { name: / contract from / });
  await expect(page.getByRole('listitem', { name: /^Permanent contract/ })).toContainText(
    'Current',
  );
  await page.getByRole('button', { name: 'Add contract' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Type' }).selectOption('contract');
  await drawer.getByRole('textbox', { name: 'Starts' }).fill(day(0));
  await drawer.getByRole('textbox', { name: 'Starts' }).press('Enter');
  await drawer.getByRole('textbox', { name: 'Monthly salary' }).fill('95000');
  await drawer.getByRole('textbox', { name: 'Terms' }).fill('One month notice.');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Contract added')).toBeVisible();
  const current = page.getByRole('listitem', { name: /^Contract contract/ });
  await expect(current).toContainText('Current');
  await expect(current).toContainText('95,000');
  await expect(page.getByRole('listitem', { name: /^Permanent contract/ })).not.toContainText(
    'open-ended',
  );
  await expect(contracts).toHaveCount(3);

  // Documents: upload a CV and verify it.
  await page.getByRole('tab', { name: 'Documents' }).click();
  await expect(page.getByText('CNIC / national ID')).toBeVisible();
  await page.getByRole('button', { name: 'Upload document' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Document type' }).selectOption('cv');
  await drawer.locator('input[type=file]').setInputFiles({
    name: 'ayesha-cv.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 demo'),
  });
  await drawer.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText('Document uploaded')).toBeVisible();
  const cv = page.getByRole('listitem').filter({ hasText: 'ayesha-cv.pdf' });
  await expect(cv).toContainText('Not verified');
  await cv.getByRole('button', { name: 'Mark verified' }).click();
  await expect(cv).toContainText('Verified by Sana Malik');

  // Exit: record, settle; a settled exit can't be undone.
  await page.getByRole('tab', { name: 'Exit' }).click();
  await expect(page.getByText('Still with the school')).toBeVisible();
  await page.getByRole('button', { name: 'Record exit' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Reason for leaving' }).selectOption('retirement');
  await drawer.getByRole('textbox', { name: 'Last working day' }).fill(day(30));
  await drawer.getByRole('textbox', { name: 'Last working day' }).press('Enter');
  await drawer.getByRole('button', { name: 'Record exit' }).click();
  await expect(page.getByText('Exit recorded')).toBeVisible();
  await expect(page.getByText('Settlement pending')).toBeVisible();
  await expect(page.locator('ui-badge').filter({ hasText: 'Resigned' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Record settlement' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'Note' }).fill('Gratuity paid by cheque 1182');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settlement saved')).toBeVisible();
  await expect(page.getByText('Gratuity paid by cheque 1182')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo exit' })).toHaveCount(0);
});
