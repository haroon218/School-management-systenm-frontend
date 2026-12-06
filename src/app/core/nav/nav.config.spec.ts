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
  });

  it('keeps the platform console out of school sessions', () => {
    const links = visible('owner', ['reports.dashboard.view', 'students.student.view']);
    expect(links).toContain('/dashboard');
    expect(links).not.toContain('/platform');
  });
});
