import { HttpErrorResponse } from '@angular/common/http';
import { FeesDemoBackend } from './fees.demo';
import { InvoicesDemoBackend } from './invoices.demo';
import { todayIso } from './invoices.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

const make = () => new InvoicesDemoBackend(new FeesDemoBackend());

describe('InvoicesDemoBackend', () => {
  it('seeds invoices with consistent totals', () => {
    const d = make();
    expect(d.invoices.length).toBeGreaterThan(20);
    for (const i of d.invoices) {
      expect(i.net_minor).toBe(i.gross_minor - i.discount_minor + i.fine_minor);
      expect(i.balance_minor).toBe(Math.max(0, i.net_minor - i.paid_minor));
      expect(i.lines.reduce((a, l) => a + l.net_minor, 0)).toBe(i.gross_minor - i.discount_minor);
    }
    // Sibling discounts reach second children.
    expect(
      d.invoices.some((i) =>
        i.lines.some((l) => l.discount_breakdown.some((b) => /sibling/i.test(b.name))),
      ),
    ).toBe(true);
  });

  it('previews exactly what a batch issues, then skips what is invoiced', () => {
    const d = make();
    const req = {
      kind: 'monthly' as const,
      month: '2027-02',
      branch_id: 'b-main',
      academic_year_id: 'y-2627',
    };
    const p = d.previewBatch(req);
    expect(p.invoices).toBeGreaterThan(0);
    expect(p.skipped.every((s) => s.reason === 'billed_by_installment')).toBe(true);
    const b = d.createBatch(req);
    (d.batches.find((x) => x.id === b.id) as { readyAt: number }).readyAt = 0;
    d.getBatch(b.id); // queued → running
    const done = d.getBatch(b.id);
    expect(done.status).toBe('done');
    expect(done.total_invoices).toBe(p.invoices);
    expect(done.total_net_minor).toBe(p.net_minor);
    const again = d.previewBatch(req);
    expect(again.invoices).toBe(0);
    expect(again.already_invoiced).toBe(p.invoices);
  });

  it('validates periods', () => {
    const d = make();
    const base = { branch_id: 'b-main', academic_year_id: 'y-2627' };
    expect(code(() => d.previewBatch({ ...base, kind: 'monthly', month: '2025-01' }))).toBe(
      'in_year',
    );
    expect(code(() => d.previewBatch({ ...base, kind: 'installment' }))).toBe('required');
    expect(
      code(() =>
        d.previewBatch({ ...base, academic_year_id: 'y-2526', kind: 'monthly', month: '2025-05' }),
      ),
    ).toBe('year_closed');
    const inst = d.previewBatch({
      ...base,
      kind: 'installment',
      installment_seq: 9,
      class_ids: ['cls-3'],
    });
    expect(inst.skipped.every((s) => s.reason === 'no_such_installment')).toBe(true);
  });

  it('filters, voids and waives', () => {
    const d = make();
    const today = todayIso();
    const overdue = d.list({ overdue: 'true' }, 500).data;
    expect(overdue.length).toBeGreaterThan(0);
    expect(overdue.every((i) => i.due_date < today && i.balance_minor > 0)).toBe(true);
    const c3 = d.list({ class_id: 'cls-3' }, 500).data;
    expect(c3.length).toBeGreaterThan(0);
    expect(d.list({ section_id: 'sec-c3-a' }, 500).data.length).toBeLessThan(c3.length);
    const page = d.list({}, 10);
    expect(page.meta.has_more).toBe(true);

    const paid = d.invoices.find((i) => i.paid_minor > 0)!;
    expect(code(() => d.void(paid.id, 'Wrong'))).toBe('invoice_has_payments');
    const unpaid = d.invoices.find((i) => i.paid_minor === 0 && i.status === 'issued')!;
    expect(d.void(unpaid.id, 'Billed twice').status).toBe('void');

    const fined = d.invoices.find((i) => i.fine_minor > 0 && i.balance_minor > 0)!;
    expect(code(() => d.waiveFine(fined.id, fined.fine_minor + 1, 'Too much'))).toBe('max_fine');
    const before = fined.net_minor;
    expect(d.waiveFine(fined.id, 100, 'Goodwill').net_minor).toBe(before - 100);
    const r = d.applyLateFees();
    expect(d.applyLateFees().invoices).toBe(0);
    expect(r.total_minor).toBe(r.invoices * 50000);
  });
});
