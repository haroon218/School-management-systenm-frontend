import { expect, test, type Page } from '@playwright/test';
import { loginDemo, openFeesTab, openSection } from './helpers';

async function exportCsv(page: Page): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
}

test('students and fee lists export as CSV', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Students');
  await expect(page.getByRole('heading', { name: 'Students', level: 1 })).toBeVisible();
  const students = await exportCsv(page);
  expect(students.name).toMatch(/^students-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(students.text.startsWith('﻿Admission no,Name,Gender')).toBe(true);
  expect(students.text.split('\r\n').length).toBeGreaterThan(3);

  await openSection(page, 'Fees');
  await openFeesTab(page, 'Invoices');
  const invoices = await exportCsv(page);
  expect(invoices.name).toMatch(/^invoices-/);
  expect(invoices.text).toContain('Invoice no,Admission no,Student,Period');

  await openFeesTab(page, 'Payments');
  const payments = await exportCsv(page);
  expect(payments.text).toContain('Receipt no,Paid at');

  await openFeesTab(page, 'Defaulters');
  const defaulters = await exportCsv(page);
  expect(defaulters.text).toContain('Admission no,Student,Class,Section,Guardian');
});
