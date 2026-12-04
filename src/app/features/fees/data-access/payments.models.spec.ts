import type { InvoiceSummary } from './invoices.models';
import { feePayer, needsReference, planAllocation, type PayerProfile } from './payments.models';

const inv = (id: string, due: string, balance: number): InvoiceSummary =>
  ({ id, number: id, due_date: due, balance_minor: balance, status: 'issued' }) as InvoiceSummary;

describe('planAllocation', () => {
  const open = [
    inv('c', '2026-06-10', 300),
    inv('a', '2026-04-10', 500),
    inv('b', '2026-05-10', 400),
  ];

  it('pays oldest first and keeps the rest as advance', () => {
    const p = planAllocation(open, new Set(), 1500);
    expect(p.lines.map((l) => [l.invoice.id, l.amount_minor])).toEqual([
      ['a', 500],
      ['b', 400],
      ['c', 300],
    ]);
    expect(p.advance_minor).toBe(300);
  });

  it('pays the selected invoices first, then the others by due date', () => {
    const p = planAllocation(open, new Set(['c']), 700);
    expect(p.lines.map((l) => [l.invoice.id, l.amount_minor])).toEqual([
      ['c', 300],
      ['a', 400],
    ]);
    expect(p.advance_minor).toBe(0);
  });

  it('ignores nothing-due invoices and non-positive amounts', () => {
    expect(planAllocation([inv('x', '2026-01-01', 0)], new Set(['x']), 100).lines).toEqual([]);
    expect(planAllocation(open, new Set(), 0)).toEqual({ lines: [], advance_minor: 0 });
  });
});

describe('payment helpers', () => {
  it('needs a reference for everything but cash', () => {
    expect(needsReference('cash')).toBe(false);
    expect(needsReference('cheque')).toBe(true);
  });

  it('picks the fee payer, then the primary contact', () => {
    const g = (id: string, payer: boolean, primary: boolean) => ({
      guardian_id: id,
      full_name: id,
      phone: '',
      relationship: 'father',
      is_fee_payer: payer,
      is_primary_contact: primary,
    });
    const p = (gs: PayerProfile['guardians']) => ({ guardians: gs }) as PayerProfile;
    expect(feePayer(p([g('m', false, true), g('f', true, false)]))?.guardian_id).toBe('f');
    expect(feePayer(p([g('m', false, false), g('f', false, true)]))?.guardian_id).toBe('f');
    expect(feePayer(p([]))).toBeUndefined();
  });
});

describe('pctChange', () => {
  it('rounds and skips a zero base', async () => {
    const { pctChange } = await import('./payments.models');
    expect(pctChange(110, 100)).toBe(10);
    expect(pctChange(105, 100)).toBe(5);
    expect(pctChange(1, 3)).toBe(-67);
    expect(pctChange(5, 0)).toBeUndefined();
  });
});
