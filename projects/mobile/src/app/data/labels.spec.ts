import { describe, expect, it } from 'vitest';
import { formatMoney } from '../core/money';
import { invoiceState, isOverdue, monthLabel, shiftMonth, ymd } from './labels';

describe('labels', () => {
  const inv = (balance: number, due: string, status: 'issued' | 'paid' | 'void' = 'issued') => ({
    balance_minor: balance,
    due_date: due,
    status,
  });

  it('calls an unpaid invoice past its date overdue, but not on the day', () => {
    expect(isOverdue(inv(100, '2026-03-09'), '2026-03-10')).toBe(true);
    expect(isOverdue(inv(100, '2026-03-10'), '2026-03-10')).toBe(false);
    expect(isOverdue(inv(0, '2026-03-01', 'paid'), '2026-03-10')).toBe(false);
    expect(isOverdue(inv(100, '2026-03-01', 'void'), '2026-03-10')).toBe(false);
    expect(invoiceState(inv(100, '2026-03-01'), '2026-03-10')).toBe('overdue');
    expect(invoiceState(inv(100, '2026-03-20'), '2026-03-10')).toBe('issued');
  });

  it('moves between months across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthLabel('2026-03')).toBe('March 2026');
    expect(ymd(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('formats minor units, with decimals only when there are some', () => {
    expect(formatMoney(2500000, 'PKR', 'en-PK')).toMatch(/25,000$/);
    expect(formatMoney(2500050, 'PKR', 'en-PK')).toMatch(/25,000\.50$/);
  });
});
