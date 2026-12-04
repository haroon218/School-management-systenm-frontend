import {
  daysLate,
  defaultMonth,
  fineTotal,
  isOverdue,
  monthsBetween,
  periodText,
  todayIso,
} from './invoices.models';

describe('invoice models', () => {
  it('lists the months of a year', () => {
    const m = monthsBetween('2026-04-01', '2027-03-31');
    expect(m).toHaveLength(12);
    expect(m[0]).toBe('2026-04');
    expect(m[8]).toBe('2026-12');
    expect(m[9]).toBe('2027-01');
    expect(monthsBetween('2026-04-15', '2026-04-20')).toEqual(['2026-04']);
  });

  it('labels periods', () => {
    expect(periodText('2026-04')).toBe('April 2026');
    expect(periodText('2027-01')).toBe('January 2027');
    expect(periodText('I2')).toBe('Installment 2');
    expect(periodText('custom')).toBe('custom');
  });

  it('knows overdue invoices', () => {
    const inv = { due_date: '2026-11-10', balance_minor: 100, status: 'issued' as const };
    expect(isOverdue(inv, '2026-11-11')).toBe(true);
    expect(isOverdue(inv, '2026-11-10')).toBe(false);
    expect(isOverdue({ ...inv, balance_minor: 0 }, '2026-12-01')).toBe(false);
    expect(isOverdue({ ...inv, status: 'void' }, '2026-12-01')).toBe(false);
    expect(daysLate('2026-11-10', '2026-11-20')).toBe(10);
    expect(daysLate('2026-11-10', '2026-11-01')).toBe(0);
  });

  it('suggests a month and sums fines', () => {
    const months = monthsBetween('2026-04-01', '2027-03-31');
    expect(defaultMonth(months, '2026-12-04')).toBe('2026-12');
    expect(defaultMonth(months, '2028-01-01')).toBe('2026-04');
    const f = (kind: 'late_fee' | 'waiver', amount_minor: number) => ({
      id: 'x',
      kind,
      amount_minor,
      reason: null,
      created_by: null,
      created_at: '',
    });
    expect(fineTotal([f('late_fee', 500), f('waiver', 200)])).toBe(300);
    expect(fineTotal([f('waiver', 200)])).toBe(0);
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
