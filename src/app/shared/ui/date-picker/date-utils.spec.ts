import { addDays, addMonths, isValidIso, monthGrid, parseDate, startOfMonth } from './date-utils';

describe('date-utils', () => {
  it('validates ISO dates strictly', () => {
    expect(isValidIso('2026-12-04')).toBe(true);
    expect(isValidIso('2026-02-30')).toBe(false);
    expect(isValidIso('04/12/2026')).toBe(false);
    expect(isValidIso(null)).toBe(false);
  });

  it('parses typed dates day-first', () => {
    expect(parseDate(' 2026-12-04 ')).toBe('2026-12-04');
    expect(parseDate('4/12/2026')).toBe('2026-12-04');
    expect(parseDate('04-12-2026')).toBe('2026-12-04');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('yesterday')).toBeNull();
  });

  it('adds days and months across boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-01-15', -2)).toBe('2025-11-15');
    expect(startOfMonth('2026-12-04')).toBe('2026-12-01');
  });

  it('builds a Monday-first 6-week grid', () => {
    const g = monthGrid('2026-12-15'); // 1 Dec 2026 is a Tuesday
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2026-11-30');
    expect(g[1]).toBe('2026-12-01');
    expect(g[41]).toBe('2027-01-10');
  });
});
