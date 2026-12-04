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
  await page.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();
}

/** Opens a fees page from the fees sub-navigation. */
export async function openFeesTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Fees' })
    .getByRole('link', { name, exact: true })
    .click();
}
