import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('upload, verify and remove a student document', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Students');
  await page.getByRole('row', { name: /Ahmed Sheikh/ }).click();
  await expect(page.getByRole('heading', { name: 'Ahmed Sheikh', level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: /Documents/ }).click();
  await expect(page.getByText('Documents', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Upload document' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('combobox', { name: 'Document type' }).selectOption('medical');
  await drawer.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(drawer.getByText('Choose a file to upload.')).toBeVisible();
  await drawer.locator('input[type=file]').setInputFiles({
    name: 'vaccination.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 demo'),
  });
  await drawer.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText('Document uploaded')).toBeVisible();

  const row = page.getByRole('listitem').filter({ hasText: 'vaccination.pdf' });
  await expect(row).toContainText('Medical record');
  await expect(row).toContainText('Not verified');
  await row.getByRole('button', { name: 'Mark verified' }).click();
  await expect(row).toContainText('Verified');
  await row.getByRole('button', { name: 'Remove Medical record' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Document removed')).toBeVisible();
  await expect(page.getByText('vaccination.pdf')).toHaveCount(0);
});
