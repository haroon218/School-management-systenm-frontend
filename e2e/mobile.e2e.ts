import { expect, test } from '@playwright/test';
import { loginDemo } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test('phones switch branch and year from the topbar menu', async ({ page }) => {
  await loginDemo(page);
  // The desktop selects are hidden below `sm`.
  await expect(page.getByRole('combobox', { name: 'Academic year' })).toBeHidden();

  const trigger = page.getByRole('button', { name: /^Branch and year:/ });
  await expect(trigger).toHaveAccessibleName('Branch and year: Main Campus · 2026–27');

  await trigger.click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitemradio', { name: 'Main Campus' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await menu.getByRole('menuitemradio', { name: '2025–26' }).click();
  await expect(trigger).toHaveAccessibleName('Branch and year: Main Campus · 2025–26');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sana');

  await trigger.click();
  await page.getByRole('menu').getByRole('menuitemradio', { name: 'North Campus' }).click();
  await expect(trigger).toHaveAccessibleName(/North Campus ·/);
  await page.screenshot({ path: 'test-results/mobile-switcher.png' });
});
