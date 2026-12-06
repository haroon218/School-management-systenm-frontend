import { expect, test } from '@playwright/test';

/** The parents' app in demo mode: talking to teachers and reading alerts. */
test('demo family: messages and notifications', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page).toHaveURL(/\/tabs\/home$/);

  // Reply in the existing conversation.
  await page.getByRole('tab', { name: 'Messages' }).click();
  const convo = page.getByTestId('thread-Reading at home');
  await expect(convo).toContainText('Ms. Sana Iqbal');
  await convo.click();
  await expect(page.getByTestId('message')).toHaveCount(3);
  await page.getByRole('textbox', { name: 'Reply' }).fill('We started the green readers.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByTestId('message')).toHaveCount(4);
  await expect(page.getByTestId('message').last()).toContainText('green readers');
  await page.locator('m-thread-page ion-back-button:not(.ion-cloned-element)').click();
  await expect(page.locator('m-thread-page')).toHaveCount(0);

  // A new message about Ayesha goes to her class teacher.
  await page.getByRole('link', { name: 'New message' }).click();
  await page.locator('m-child-switcher button:visible', { hasText: 'Ayesha' }).click();
  await expect(page.getByTestId('msg-to')).toContainText('Mr. Bilal Ahmed');
  await page.getByRole('textbox', { name: 'Subject (optional)' }).fill('Sports kit');
  await page.getByRole('textbox', { name: 'Message' }).fill('Does Ayesha need her kit on Friday?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('message')).toHaveCount(1);
  await expect(page.locator('ion-title:visible')).toHaveText('Sports kit');

  // Notifications under More.
  await page.getByRole('tab', { name: 'More' }).click();
  await expect(page.getByTestId('more-notifications')).toContainText('2');
  await page.getByTestId('more-notifications').click();
  await page.getByTestId('alert-an-1').click();
  await page.getByRole('button', { name: 'Mark all read' }).click();
  await expect(page.getByRole('button', { name: 'Mark all read' })).toHaveCount(0);
});
