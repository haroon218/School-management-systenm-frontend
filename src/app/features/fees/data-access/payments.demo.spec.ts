import { HttpErrorResponse } from '@angular/common/http';
import { FeesDemoBackend } from './fees.demo';
import { InvoicesDemoBackend } from './invoices.demo';
import { isOverdue, todayIso } from './invoices.models';
import { PaymentsDemoBackend } from './payments.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error as { code: string; errors?: { field: string }[] };
  }
  return null;
};

const make = () => {
  const inv = new InvoicesDemoBackend(new FeesDemoBackend());
  return { inv, pay: new PaymentsDemoBackend(inv) };
};

/** A student with at least two open invoices. */
const debtor = (inv: InvoicesDemoBackend) => {
  const open = (id: string) =>
    inv.invoices
      .filter((i) => i.student_id === id && i.balance_minor > 0 && i.status !== 'void')
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const s = inv.students.find((x) => open(x.id).length >= 2)!;
  return { s, open: () => open(s.id) };
};

describe('PaymentsDemoBackend', () => {
  it('seeds a receipt for every paid amount', () => {
    const { inv, pay } = make();
    const paid = inv.invoices.reduce((a, i) => a + i.paid_minor, 0);
    expect(pay.payments.reduce((a, p) => a + p.amount_minor, 0)).toBe(paid);
    expect(new Set(pay.payments.map((p) => p.receipt_no)).size).toBe(pay.payments.length);
  });

  it('allocates FIFO, keeps an overpayment as advance and is idempotent', () => {
    const { inv, pay } = make();
    const { s, open } = debtor(inv);
    const [first, second] = open();
    const due = open().reduce((a, i) => a + i.balance_minor, 0);
    const p = pay.create({
      student_id: s.id,
      amount_minor: due + 1000,
      mode: 'cash',
      idempotency_key: 'k1',
    });
    expect(p.allocations[0].invoice_id).toBe(first.id);
    expect(p.allocations[1].invoice_id).toBe(second.id);
    expect(p.credit_minor).toBe(1000);
    expect(open()).toEqual([]);
    const again = pay.create({
      student_id: s.id,
      amount_minor: 5,
      mode: 'cash',
      idempotency_key: 'k1',
    });
    expect(again.id).toBe(p.id);
  });

  it('honours explicit allocations before FIFO and validates them', () => {
    const { inv, pay } = make();
    const { s, open } = debtor(inv);
    const [first, second] = open();
    const p = pay.create({
      student_id: s.id,
      amount_minor: 100,
      mode: 'cheque',
      reference: 'CHQ-1',
      idempotency_key: 'k2',
      allocations: [{ invoice_id: second.id, amount_minor: 100 }],
    });
    expect(p.allocations).toEqual([
      expect.objectContaining({ invoice_id: second.id, amount_minor: 100 }),
    ]);
    expect(inv.get(first.id).paid_minor).toBe(first.paid_minor);
    const bad = code(() =>
      pay.create({
        student_id: s.id,
        amount_minor: 10,
        mode: 'cash',
        idempotency_key: 'k3',
        allocations: [{ invoice_id: first.id, amount_minor: 20 }],
      }),
    );
    expect(bad?.errors?.[0].field).toBe('allocations.0.amount_minor');
  });

  it('reverses a payment once, reopening its invoices', () => {
    const { inv, pay } = make();
    const { s, open } = debtor(inv);
    const before = open()[0];
    const p = pay.create({
      student_id: s.id,
      amount_minor: before.balance_minor,
      mode: 'cash',
      idempotency_key: 'k4',
    });
    expect(inv.get(before.id).status).toBe('paid');
    pay.reverse(p.id, 'Wrong student');
    expect(inv.get(before.id).balance_minor).toBe(before.balance_minor);
    expect(code(() => pay.reverse(p.id, 'again'))?.code).toBe('payment_reversed');
  });

  it('keeps a running ledger balance equal to what is owed', () => {
    const { inv, pay } = make();
    const { s } = debtor(inv);
    const l = pay.studentLedger(s.id);
    const owed = inv.invoices
      .filter((i) => i.student_id === s.id && i.status !== 'void')
      .reduce((a, i) => a + i.balance_minor, 0);
    expect(l.balance_minor).toBe(owed);
    expect(l.entries.at(-1)?.balance_minor).toBe(owed);
    const fam = pay.familyLedger(pay.profile(s.id).guardians[0].guardian_id);
    expect(fam.students.some((x) => x.id === s.id)).toBe(true);
  });

  it('lists defaulters longest overdue first with filters', () => {
    const { inv, pay } = make();
    const all = pay.defaulters({}, 100);
    expect(all.meta.total).toBe(all.data.length);
    expect(all.data.length).toBeGreaterThan(0);
    const today = todayIso();
    for (const d of all.data) {
      const owed = inv.invoices
        .filter((i) => i.student_id === d.student_id && isOverdue(i, today))
        .reduce((a, i) => a + i.balance_minor, 0);
      expect(d.overdue_minor).toBe(owed);
    }
    const days = all.data.map((d) => d.days_overdue);
    expect([...days].sort((a, b) => b - a)).toEqual(days);
    const long = pay.defaulters({ min_days: 60 }, 100).data;
    expect(long.every((d) => d.days_overdue >= 60)).toBe(true);
  });

  it('counts overdue reminders like the defaulters list', () => {
    const { pay } = make();
    const defs = pay.defaulters({ min_days: 1 }, 1000).data;
    const r = pay.sendReminders({ kind: 'overdue', dry_run: true });
    expect(r.students).toBe(defs.length);
    expect(r.balance_minor).toBe(defs.reduce((a, d) => a + d.overdue_minor, 0));
    expect(r.dry_run).toBe(true);
    const due = pay.sendReminders({ kind: 'due', within_days: 60 });
    expect(due.kind).toBe('due');
    expect(due.dry_run).toBe(false);
  });

  it('summarises the desk: ageing buckets add up, today matches its modes', () => {
    const { pay } = make();
    const d = pay.accountantDashboard();
    const a = d.ageing;
    expect(
      a.current_minor + a.d1_30_minor + a.d31_60_minor + a.d61_90_minor + a.d90_plus_minor,
    ).toBe(a.outstanding_minor);
    expect(d.today.by_mode.reduce((x, m) => x + m.amount_minor, 0)).toBe(d.today.total_minor);
    expect(d.defaulters.length).toBeLessThanOrEqual(5);
    const amounts = d.defaulters.map((x) => x.overdue_minor);
    expect([...amounts].sort((x, y) => y - x)).toEqual(amounts);
  });
});
