import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('enquiry → follow-up → application → accept → enrol', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Admissions');
  await expect(page.getByRole('heading', { name: 'Admissions', level: 1 })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Aleena Khan/ })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Admissions' });
  await nav.getByRole('link', { name: 'Enquiries' }).click();
  await expect(page.getByRole('button', { name: /Rayyan Chaudhry/ })).toBeVisible();

  await page.getByRole('button', { name: 'New enquiry' }).click();
  let drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Log enquiry' }).click();
  await expect(drawer.getByRole('alert').getByText("Enter the child's name.")).toBeVisible();
  await drawer.getByRole('textbox', { name: "Child's name" }).fill('Zara Malik');
  await drawer.getByRole('combobox', { name: 'Class wanted' }).selectOption({ label: 'Class 1' });
  await drawer.getByRole('textbox', { name: 'Parent or guardian' }).fill('Adeel Malik');
  await drawer.getByRole('textbox', { name: 'Phone' }).fill('0300 1112223');
  await drawer.getByRole('button', { name: 'Log enquiry' }).click();
  await expect(drawer).toBeHidden();

  await page.getByRole('button', { name: 'Zara Malik, New' }).click();
  drawer = page.getByRole('dialog');
  await drawer.getByRole('textbox', { name: 'What was discussed' }).fill('Booked a school tour');
  await drawer.getByRole('button', { name: 'Add follow-up' }).click();
  await expect(drawer.getByText('Booked a school tour')).toBeVisible();
  await expect(drawer.getByText('Contacted', { exact: true }).first()).toBeVisible();
  await drawer.getByRole('button', { name: 'Start application' }).click();

  drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('textbox', { name: 'First name' })).toHaveValue('Zara');
  await drawer.getByRole('textbox', { name: 'Date of birth' }).fill('03/03/2019');
  await drawer.getByRole('textbox', { name: 'Date of birth' }).press('Enter');
  await drawer.getByRole('combobox', { name: 'Gender' }).selectOption('female');
  await drawer.getByRole('checkbox', { name: 'I confirm the details are correct' }).check();
  await drawer.getByRole('button', { name: 'Submit application' }).click();

  await expect(page.getByRole('heading', { name: 'Zara Malik', level: 1 })).toBeVisible();
  const docs = page.getByRole('list', { name: 'Documents' });
  await expect(docs.getByText('No documents yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  let upload = page.getByRole('dialog');
  await upload.locator('input[type=file]').setInputFiles({
    name: 'b-form.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 demo'),
  });
  await upload.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(docs.getByText('Birth certificate')).toBeVisible();
  await expect(docs.getByText(/b-form\.pdf/)).toBeVisible();
  await page.getByRole('button', { name: 'Record result' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Score' }).fill('81.5');
  await dialog.getByRole('button', { name: 'Save result' }).click();
  await expect(page.getByText('81.5 / 100 (81.5%)')).toBeVisible();

  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Accepted', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Enrol', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Section' }).selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Enrol', exact: true }).click();
  await expect(page.getByText(/Enrolled .* as ADM-/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Student profile' })).toBeVisible();
});

test('a family applies online; the form builder validates questions', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Admissions');
  await page
    .getByRole('navigation', { name: 'Admissions' })
    .getByRole('link', { name: 'Online form' })
    .click();
  await expect(page.getByRole('switch', { name: 'Accept online applications' })).toBeVisible();
  await page.getByRole('button', { name: 'Add question' }).click();
  await expect(page.getByRole('textbox', { name: 'Question 4' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Type' }).nth(3).selectOption('select');
  await page.getByRole('button', { name: 'Save form' }).click();
  await expect(page.getByRole('alert').getByText('Question 4: give it a label.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Question 4' }).fill('Preferred campus bus');
  await page
    .getByRole('textbox', { name: 'Options, one per line' })
    .nth(1)
    .fill('Route A\nRoute B');
  await page.getByRole('button', { name: 'Save form' }).click();
  await expect(page.getByText('Form saved and open')).toBeVisible();
  await expect(page.getByText('/apply/greenfield/main')).toBeVisible();

  // The public form (a fresh visit, no sign-in): the demo school is served from memory.
  await page.goto('/apply/greenfield/main');
  await expect(page.getByRole('heading', { name: 'Greenfield Grammar School' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert').getByText('Pick the class.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Class applying for' }).selectOption({ label: 'Prep' });
  await page.getByRole('textbox', { name: "Child's first name" }).fill('Noor');
  await page.getByRole('textbox', { name: 'Last name' }).fill('Hassan');
  await page.getByRole('textbox', { name: 'Date of birth' }).fill('10/10/2021');
  await page.getByRole('textbox', { name: 'Date of birth' }).press('Enter');
  await page.getByRole('combobox', { name: 'Gender' }).selectOption('female');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: "Parent or guardian's name" }).fill('Hassan Ali');
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('0312 4445556');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('combobox', { name: 'Religion' }).selectOption('Islam');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'birth.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'report.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('jpeg') },
  ]);
  await page
    .getByRole('combobox', { name: 'What is report.jpg?' })
    .selectOption('previous_school_record');
  await expect(page.getByRole('combobox', { name: 'What is birth.pdf?' })).toHaveValue(
    'birth_certificate',
  );
  await page.getByRole('button', { name: 'Submit application' }).click();
  await expect(
    page.getByRole('alert').getByText('I confirm the details are correct is required.'),
  ).toBeVisible();
  await page.getByRole('checkbox', { name: 'I confirm the details are correct' }).check();
  await page.getByRole('button', { name: 'Submit application' }).click();
  await expect(page.getByRole('heading', { name: 'Application received' })).toBeVisible();
  await expect(page.getByText(/^APP-\d{5}$/)).toBeVisible();
});
