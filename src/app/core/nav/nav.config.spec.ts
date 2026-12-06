import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, navVisible } from './nav.config';

const items = ADMIN_NAV.flatMap((s) => s.items);
const visible = (type: Parameters<typeof navVisible>[1], perms: string[]) =>
  items
    .filter((i) => navVisible(i, type, (p) => !p.length || p.some((x) => perms.includes(x))))
    .map((i) => i.link);

describe('navVisible', () => {
  it('shows a platform admin only the platform console', () => {
    expect(visible('platform_admin', ['platform.tenant.view'])).toEqual([
      '/platform',
      '/platform/tenants',
    ]);
    expect(
      visible('platform_admin', ['platform.tenant.view', 'platform.announcement.manage']),
    ).toContain('/platform/announcements');
  });

  it('keeps the platform console out of school sessions', () => {
    const links = visible('owner', ['reports.dashboard.view', 'students.student.view']);
    expect(links).toContain('/dashboard');
    expect(links).not.toContain('/platform');
  });

  it('hides modules outside the school plan, but never without a module list', () => {
    const can = () => true;
    const library = items.find((i) => i.link === '/library')!;
    expect(navVisible(library, 'owner', can, ['M00', 'M16'])).toBe(true);
    expect(navVisible(library, 'owner', can, ['M00', 'M07'])).toBe(false);
    expect(navVisible(library, 'owner', can)).toBe(true);
  });
});
