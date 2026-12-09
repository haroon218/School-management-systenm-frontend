import { type Page, expect } from '@playwright/test';

/** Signs in to the in-memory demo workspace (dev builds only) and waits for the dashboard. */
export async function loginDemo(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore demo workspace' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * The demo session lives in memory, so tests move around by clicking — a page.goto would sign out.
 * Opens a top-level section from the sidebar.
 */
export async function openSection(page: Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Main' });
  const link = nav.getByRole('link', { name, exact: true });
  const group = nav.getByRole('button', { name, exact: true });
  await expect(link.or(group).first()).toBeVisible();
  if (await link.count()) {
    await link.first().click();
    return;
  }
  // A module with sub-pages expands in the sidebar; its first page is the section's landing page.
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  const id = await group.getAttribute('aria-controls');
  await page.locator(`[id="${id}"]`).getByRole('link').first().click();
}

/** Opens a fees page from the fees sub-navigation. */
export async function openFeesTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Fees' })
    .getByRole('link', { name, exact: true })
    .click();
}

/** Opens one of a module's pages from its expanded sidebar group (e.g. Leave → Requests). */
export async function openPage(page: Page, section: string, name: string): Promise<void> {
  const group = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: section, exact: true });
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  const id = await group.getAttribute('aria-controls');
  await page.locator(`[id="${id}"]`).getByRole('link', { name, exact: true }).click();
}
