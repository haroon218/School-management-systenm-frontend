import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('read and reply to a conversation, then start a new one', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Messages');
  await expect(page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible();

  const list = page.getByRole('list', { name: 'Conversations' });
  await list.getByRole('link', { name: /Raza Ahmed/ }).click();
  await expect(page.getByRole('heading', { name: 'Maths homework', level: 2 })).toBeVisible();
  await expect(page.getByText('Could you check page 42 again?').last()).toBeVisible();
  await page.getByRole('textbox', { name: 'Message' }).fill('Checked, all correct now.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Checked, all correct now.').last()).toBeVisible();

  await page.getByRole('button', { name: 'New conversation' }).click();
  const drawer = page.getByRole('dialog');
  const pickStudent = async (q: string, name: RegExp) => {
    const box = drawer.getByRole('combobox', { name: 'Student' });
    await box.fill(q);
    await expect(page.getByRole('option', { name })).toBeAttached();
    await box.press('ArrowDown');
    await box.press('Enter');
  };
  await pickStudent('Zara', /Zara Siddiqui/);
  await expect(drawer.getByText(/has a portal account yet/)).toBeVisible();
  await pickStudent('Bilal', /Bilal Ahmed/);
  await expect(drawer.getByText('Tariq Ahmed')).toBeVisible();
  await drawer.getByRole('textbox', { name: 'Subject' }).fill('Field trip');
  await drawer.getByRole('textbox', { name: 'Message' }).fill('The bus leaves at 8 sharp.');
  await drawer.getByRole('button', { name: 'Send' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Field trip', level: 2 })).toBeVisible();
  await expect(list.getByRole('link', { name: /Tariq Ahmed/ })).toBeVisible();
});
