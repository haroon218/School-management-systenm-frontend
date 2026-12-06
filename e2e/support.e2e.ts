import { expect, test } from '@playwright/test';
import { loginDemo, openSection } from './helpers';

test('school support: read a reply, resolve, raise a ticket and reply', async ({ page }) => {
  await loginDemo(page);
  await openSection(page, 'Help & support');
  await expect(page.getByRole('heading', { name: 'Help & support', level: 1 })).toBeVisible();
  const list = page.getByTestId('tickets');
  const answered = list.locator('a').filter({ hasText: 'March fee collection report' });
  await expect(answered).toContainText('New reply');

  // The reply from support, then resolve from the callout.
  await answered.click();
  await expect(page.getByTestId('ticket-subject')).toContainText('March fee collection report');
  await expect(page.getByTestId('msg-theirs').last()).toContainText('Fixed.');
  await expect(page.getByTestId('msg-theirs').last()).toContainText('Support');
  await page.getByTestId('answered-callout').getByRole('button', { name: 'Yes, resolved' }).click();
  await expect(page.getByTestId('ticket-status')).toContainText('Resolved');
  await expect(page.getByTestId('composer-notice')).toContainText('reopens');

  // A new ticket: the send button waits for a category, subject and details.
  await page.getByRole('link', { name: 'Help & support' }).first().click();
  await page.getByRole('button', { name: 'New ticket' }).first().click();
  const dialog = page.getByRole('dialog');
  const send = dialog.getByRole('button', { name: 'Send to support' });
  await expect(send).toBeDisabled();
  await dialog
    .getByTestId('ticket-categories')
    .locator('label')
    .filter({ hasText: 'Plan & billing' })
    .click();
  await dialog.getByLabel('Subject').fill('Add the hostel module');
  await dialog.getByLabel('Details').fill('We open boarding in April. What would it cost?');
  await dialog.getByRole('switch').click();
  await send.click();
  await expect(page.getByText(/sent\. We'll reply here\./)).toBeVisible();
  await expect(page.getByTestId('ticket-subject')).toContainText('Add the hostel module');
  await expect(page.getByTestId('ticket-status')).toContainText('With support');
  await expect(page.getByText('Urgent').first()).toBeVisible();

  // Reply with Ctrl+Enter.
  await page.getByLabel('Your reply').fill('Also: 60 boarders to start.');
  await page.getByLabel('Your reply').press('Control+Enter');
  await expect(page.getByTestId('msg-mine')).toHaveCount(2);
  await expect(page.getByLabel('Your reply')).toHaveValue('');
});

test('console support: triage and answer a ticket', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /platform console/ }).click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Support' })
    .click();
  await expect(page.getByRole('heading', { name: 'Support inbox', level: 1 })).toBeVisible();
  const inbox = page.getByTestId('inbox');
  // Waiting on us first, urgent on top.
  await expect(inbox.locator('a').first()).toContainText('Parents can’t sign in');

  await page.getByTestId('inbox-search').fill('riverside');
  await expect(inbox.locator('a')).toHaveCount(1);
  await page.getByTestId('inbox-search').fill('');
  await expect(inbox.locator('a').first()).toContainText('Parents can’t sign in');
  await inbox.locator('a').first().click();
  await expect(page.getByTestId('ticket-subject')).toContainText('Parents can’t sign in');
  await expect(page.getByTestId('ticket-status')).toContainText('Needs reply');

  // Assign, then answer using a quick start: the ticket moves to the school.
  await page.getByRole('button', { name: 'Assign to me' }).click();
  await expect(page.getByText('Assigned to you.')).toBeVisible();
  await page.getByRole('button', { name: 'Looking into it' }).click();
  await expect(page.getByLabel('Your reply')).toHaveValue(/looking into this now/);
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByText('Reply sent.')).toBeVisible();
  await expect(page.getByTestId('ticket-status')).toContainText('Waiting on school');

  // Lower the priority and resolve.
  await page.getByTestId('triage-priority').getByRole('radio', { name: 'Normal' }).click();
  await expect(page.getByText('Priority set to normal.')).toBeVisible();
  await page.getByTestId('triage-status').getByRole('radio', { name: 'Resolved' }).click();
  await expect(page.getByTestId('ticket-status')).toContainText('Resolved');

  await page.getByRole('link', { name: 'Support inbox' }).click();
  await expect(inbox).not.toContainText('Parents can’t sign in');
});
