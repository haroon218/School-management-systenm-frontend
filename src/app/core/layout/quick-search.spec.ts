import { describe, expect, it } from 'vitest';
import { matchPages } from './quick-search';

const pages = [
  { label: 'Collect', module: 'Fees', link: '/fees/collect', icon: 'wallet' as const },
  { label: 'Invoices', module: 'Fees', link: '/fees/invoices', icon: 'wallet' as const },
  { label: 'Students', module: 'Students', link: '/students', icon: 'users' as const },
  {
    label: 'Mark attendance',
    module: 'Attendance',
    link: '/attendance/mark',
    icon: 'check' as const,
  },
];

describe('matchPages', () => {
  it('matches every word against the module and page label', () => {
    expect(matchPages(pages, 'fees inv').map((h) => h.link)).toEqual(['/fees/invoices']);
    expect(matchPages(pages, 'FEES').map((h) => h.link)).toEqual([
      '/fees/collect',
      '/fees/invoices',
    ]);
  });
  it('ranks labels that start with the query first', () => {
    expect(matchPages(pages, 'mark')[0].link).toBe('/attendance/mark');
    expect(matchPages(pages, 'stu')[0]).toMatchObject({ label: 'Students', detail: 'Open page' });
  });
  it('returns nothing for blank or unknown text, and honours the limit', () => {
    expect(matchPages(pages, '   ')).toEqual([]);
    expect(matchPages(pages, 'zzz')).toEqual([]);
    expect(matchPages(pages, 'e', 2)).toHaveLength(2);
  });
});
