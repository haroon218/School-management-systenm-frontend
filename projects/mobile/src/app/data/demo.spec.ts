import { describe, expect, it } from 'vitest';
import { FamilyDemo } from './demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

describe('FamilyDemo', () => {
  it('lists the family’s children', () => {
    expect(new FamilyDemo().children().map((c) => c.full_name)).toEqual([
      'Ahmed Khan',
      'Ayesha Khan',
    ]);
  });

  it('marks a notice read when opened and acknowledges only those that ask', () => {
    const d = new FamilyDemo();
    expect(d.listNotices(true).map((n) => n.id)).toEqual(['n-1']);
    expect(d.notice('n-1').read_at).not.toBeNull();
    expect(d.listNotices(true)).toEqual([]);
    expect(d.acknowledge('n-1').acknowledged_at).not.toBeNull();
    expect(code(() => d.acknowledge('n-2'))).toBe('no_ack_needed');
    expect(code(() => d.notice('nope'))).toBe('not_found');
  });

  it('sums what Ahmed owes, with last month overdue and this month still to come', () => {
    const f = new FamilyDemo().fees('stu-1');
    expect(f.balance_minor).toBe(2700000);
    expect(f.overdue_minor).toBe(1200000);
    expect(f.next_due).not.toBeNull();
    expect(f.invoices.map((i) => i.number)).toEqual(['INV-00161', 'INV-00131', 'INV-00101']);
    expect(f.payments[0].receipt_no).toBe('RCT-00112');
    expect('lines' in f.invoices[0]).toBe(false);
  });

  it('shows Ayesha paid up with an advance', () => {
    const d = new FamilyDemo();
    const f = d.fees('stu-5');
    expect(f.overdue_minor).toBe(0);
    expect(f.available_credit_minor).toBe(200000);
    expect(f.balance_minor).toBe(1400000 - 200000);
    expect(d.payment('pay-4').allocations[0].invoice_number).toBe('INV-00132');
    expect(code(() => d.fees('stu-x'))).toBe('not_found');
    expect(code(() => d.invoice('nope'))).toBe('not_found');
  });

  it('marks weekdays up to today and counts them', () => {
    const d = new FamilyDemo();
    const a = d.attendance('stu-1');
    expect(a.counts.total).toBe(a.days.length);
    const weekday = (iso: string) => {
      const [y, m, dd] = iso.split('-').map(Number);
      return new Date(y, m - 1, dd).getDay();
    };
    expect(a.days.every((x) => weekday(x.date) !== 0 && weekday(x.date) !== 6)).toBe(true);
    expect(d.attendance('stu-1', '2001-01').days).toEqual([]);
    expect(d.attendance('stu-1', '2001-01').percentage).toBeNull();
    expect(code(() => d.attendance('stu-1', 'March'))).toBe('invalid_month');
    expect(d.attendance('stu-5').today).toBeNull();
  });
});
