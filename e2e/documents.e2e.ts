import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('issue a bonafide certificate, then revoke it', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Certificates');
  await expect(page.getByRole('heading', { name: 'Certificates', level: 1 })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'CRT-00001' })).toBeVisible();

  await page.getByRole('button', { name: 'Issue certificates' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Issue certificate' }).click();
  await expect(drawer.getByRole('alert').getByText('Pick at least one student.')).toBeVisible();
  await drawer.getByRole('searchbox', { name: 'Find students' }).fill('Bilal');
  await drawer.getByRole('button', { name: 'Add Bilal Ahmed' }).click();
  await drawer.getByRole('textbox', { name: 'Purpose' }).fill('a scholarship application');
  await drawer.getByRole('button', { name: 'Show preview' }).click();
  await expect(
    drawer.frameLocator('iframe').getByText(/Bilal Ahmed, son of Tariq Ahmed/),
  ).toBeVisible();
  await drawer.getByRole('button', { name: 'Issue certificate' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText('Certificate CRT-00004 issued.')).toBeVisible();

  await page.getByRole('cell', { name: 'CRT-00004' }).click();
  await expect(page.getByRole('heading', { name: 'Bilal Ahmed', level: 1 })).toBeVisible();
  await expect(page.frameLocator('iframe').getByText(/a scholarship application/)).toBeVisible();
  await page.getByRole('button', { name: 'Revoke' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Revoke' }).click();
  await expect(dialog.getByText('Say why the certificate is revoked.')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('Wrong purpose');
  await dialog.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByText('Revoked', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Wrong purpose/)).toBeVisible();
});

test('design a template; anyone can verify a certificate by its code', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Certificates');
  await page
    .getByRole('navigation', { name: 'Certificates' })
    .getByRole('link', { name: 'Templates' })
    .click();
  await expect(page.getByRole('heading', { name: 'Bonafide certificate' })).toBeVisible();
  await page.getByRole('link', { name: 'New template' }).click();
  const body = page.getByRole('textbox', { name: 'Certificate text' });
  await body.fill('Awarded to {{student.nam}}');
  await page.getByRole('button', { name: 'Save template' }).click();
  await expect(
    page.getByRole('alert').getByText(/Unknown placeholder \{\{student.nam\}\}/),
  ).toBeVisible();
  await body.fill('Awarded to ');
  await page.getByRole('button', { name: "Student's full name" }).click();
  await expect(body).toHaveValue('Awarded to {{student.name}}');
  await page.getByRole('textbox', { name: 'Template name' }).fill('Sports award');
  await expect(page.frameLocator('iframe').getByText('Awarded to Ayesha Khan')).toBeVisible();
  await page.getByRole('button', { name: 'Save template' }).click();
  await expect(page.getByText('Template “Sports award” saved')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sports award' })).toBeVisible();

  // Public verification of a seeded certificate (fresh visit, no sign-in).
  await page
    .getByRole('navigation', { name: 'Certificates' })
    .getByRole('link', { name: 'Issued register' })
    .click();
  await page.getByRole('cell', { name: 'CRT-00001' }).click();
  const link = await page
    .getByRole('link', { name: /\/verify\/greenfield\// })
    .getAttribute('href');
  await page.goto(new URL(link!).pathname);
  await expect(page.getByRole('heading', { name: 'Genuine certificate' })).toBeVisible();
  await expect(page.getByText('Ayesha Khan')).toBeVisible();
  await page.goto('/verify/greenfield/NOTACODE00');
  await expect(page.getByText('No certificate matches this code')).toBeVisible();
});
