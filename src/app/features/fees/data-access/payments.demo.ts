import type { ListResponse } from '../../../core/http/api.models';
import type { StudentOption } from './fees.models';
import { DEMO_SECTIONS, fail, type InvoicesDemoBackend, type RosterStudent } from './invoices.demo';
import { type Invoice, isOverdue, todayIso } from './invoices.models';
import type {
  AccountantDashboard,
  Defaulter,
  FeeAgeing,
  DefaulterFilters,
  Ledger,
  LedgerEntry,
  Payment,
  PaymentFilters,
  PaymentMode,
  PaymentRequest,
  PaymentSummary,
  PayerProfile,
  ReminderRequest,
  ReminderResult,
} from './payments.models';

let seq = 7000;
const nid = (p: string) => `${p}-${++seq}`;

const SEED_MODES: PaymentMode[] = [
  'cash',
  'cash',
  'bank_deposit',
  'cash',
  'online',
  'cheque',
  'cash',
  'wallet',
];
const FATHERS = ['Imran', 'Tariq', 'Kamran', 'Asif', 'Naveed', 'Shahid', 'Faisal', 'Zahid'];

const open = (i: Invoice) =>
  (i.status === 'issued' || i.status === 'partially_paid') && i.balance_minor > 0;
const byDue = (a: Invoice, b: Invoice) =>
  a.due_date.localeCompare(b.due_date) || a.number.localeCompare(b.number);
const day = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);

/** Payments, ledgers and defaulters for demo mode, on top of the invoices demo (shared state). */
export class PaymentsDemoBackend {
  payments: Payment[] = [];
  private receipt = 0;
  private keys = new Map<string, string>();

  constructor(private readonly inv: InvoicesDemoBackend) {
    this.seed();
  }

  /** One receipt per invoice the invoices demo marked (part) paid, a few days after it was issued. */
  private seed(): void {
    const nowMs = Date.now();
    const paid = this.inv.invoices
      .filter((i) => i.paid_minor > 0)
      .map((i, k) => {
        const at = new Date(`${i.issue_date}T05:00:00Z`);
        at.setUTCDate(at.getUTCDate() + (k % 9));
        at.setUTCMinutes((k * 17) % 60);
        return { i, k, at: Math.min(at.getTime(), nowMs - 3_600_000) };
      })
      .sort((a, b) => a.at - b.at);
    for (const { i, k, at } of paid) {
      const s = this.inv.student(i.student_id)!;
      const mode = SEED_MODES[k % SEED_MODES.length];
      this.payments.push({
        ...this.base(s, i.paid_minor, mode, new Date(at).toISOString()),
        reference: mode === 'cash' ? null : `${mode === 'cheque' ? 'CHQ' : 'TXN'}-${40210 + k}`,
        allocations: [this.alloc(i, i.paid_minor)],
      });
    }
  }

  private base(s: RosterStudent, amount: number, mode: PaymentMode, paidAt: string): Payment {
    const g = this.guardian(s);
    return {
      id: nid('pay'),
      branch_id: 'b-main',
      student_id: s.id,
      student_name: s.full_name,
      admission_no: s.admission_no,
      receipt_no: `RCT-${String(++this.receipt).padStart(5, '0')}`,
      amount_minor: amount,
      mode,
      reference: null,
      paid_at: paidAt,
      status: 'completed',
      created_at: paidAt,
      payer_guardian_id: g.guardian_id,
      payer_name: g.full_name,
      received_by: 'usr-owner',
      notes: null,
      reversed_reason: null,
      reversed_by: null,
      reversed_at: null,
      credit_minor: 0,
      allocations: [],
    };
  }

  private alloc(i: Invoice, amount: number) {
    return {
      invoice_id: i.id,
      invoice_number: i.number,
      period_label: i.period_label,
      amount_minor: amount,
    };
  }

  private guardian(s: RosterStudent): PayerProfile['guardians'][number] {
    const last = s.full_name.split(' ').at(-1);
    return {
      guardian_id: `gdn-${s.family + 1}`,
      full_name: `${FATHERS[s.family % FATHERS.length]} ${last}`,
      phone: `+92 300 ${String(5550000 + s.family * 137).slice(-7)}`,
      relationship: 'father',
      is_fee_payer: true,
      is_primary_contact: true,
    };
  }

  private studentOr404(id: string): RosterStudent {
    const s = this.inv.student(id);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    return s;
  }

  private classLabel(s: RosterStudent): string {
    const c = this.inv.fees.classes().find((x) => x.id === s.class_id)?.name ?? 'Class';
    const sec = DEMO_SECTIONS.find((x) => x.id === s.section_id)?.name;
    return sec ? `${c} ${sec}` : c;
  }

  // ── Students ────────────────────────────────────────────────────────────
  searchStudents(q: string): StudentOption[] {
    const t = q.trim().toLowerCase();
    return this.inv.students
      .filter(
        (s) => s.full_name.toLowerCase().includes(t) || s.admission_no.toLowerCase().includes(t),
      )
      .slice(0, 10)
      .map((s) => ({
        id: s.id,
        full_name: s.full_name,
        admission_no: s.admission_no,
        class_label: this.classLabel(s),
      }));
  }

  profile(id: string): PayerProfile {
    const s = this.studentOr404(id);
    return {
      id: s.id,
      full_name: s.full_name,
      admission_no: s.admission_no,
      class_label: this.classLabel(s),
      guardians: [this.guardian(s)],
      siblings: this.inv.students
        .filter((x) => x.family === s.family && x.id !== s.id)
        .map((x) => ({ id: x.id, full_name: x.full_name, admission_no: x.admission_no })),
    };
  }

  // ── Payments ────────────────────────────────────────────────────────────
  create(r: PaymentRequest): Payment {
    const known = this.keys.get(r.idempotency_key);
    if (known) return this.get(known);
    const s = this.studentOr404(r.student_id);
    if (!Number.isInteger(r.amount_minor) || r.amount_minor < 1)
      throw fail(422, 'validation_failed', 'Enter an amount.', 'amount_minor');
    if (r.paid_at && r.paid_at > new Date(Date.now() + 60_000).toISOString())
      throw fail(422, 'validation_failed', "The payment date can't be in the future.", 'paid_at');
    const mine = this.inv.invoices.filter((i) => i.student_id === s.id && open(i)).sort(byDue);
    let left = r.amount_minor;
    const plan: [Invoice, number][] = [];
    for (const [n, a] of (r.allocations ?? []).entries()) {
      const i = mine.find((x) => x.id === a.invoice_id);
      if (!i)
        throw fail(
          422,
          'validation_failed',
          'Not an unpaid invoice of this student.',
          `allocations.${n}.invoice_id`,
        );
      if (a.amount_minor > i.balance_minor)
        throw fail(
          422,
          'validation_failed',
          "More than the invoice's balance.",
          `allocations.${n}.amount_minor`,
        );
      if (a.amount_minor > left)
        throw fail(
          422,
          'validation_failed',
          'Allocations exceed the payment amount.',
          `allocations.${n}.amount_minor`,
        );
      plan.push([i, a.amount_minor]);
      left -= a.amount_minor;
    }
    for (const i of mine) {
      if (!left) break;
      const already = plan.find(([x]) => x === i)?.[1] ?? 0;
      const take = Math.min(left, i.balance_minor - already);
      if (take > 0) {
        plan.push([i, take]);
        left -= take;
      }
    }
    const p = this.base(s, r.amount_minor, r.mode, r.paid_at ?? new Date().toISOString());
    p.reference = r.reference?.trim() || null;
    p.notes = r.notes?.trim() || null;
    p.credit_minor = left;
    p.created_at = new Date().toISOString();
    const merged = new Map<Invoice, number>();
    for (const [i, a] of plan) merged.set(i, (merged.get(i) ?? 0) + a);
    for (const [i, a] of merged) {
      this.inv.settle(i, a);
      p.allocations.push(this.alloc(i, a));
    }
    this.payments.push(p);
    this.keys.set(r.idempotency_key, p.id);
    return p;
  }

  get(id: string): Payment {
    const p = this.payments.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Payment not found.');
    return p;
  }

  reverse(id: string, reason: string): Payment {
    const p = this.get(id);
    if (p.status === 'reversed')
      throw fail(409, 'payment_reversed', 'This payment is already reversed.');
    for (const a of p.allocations) {
      const i = this.inv.invoices.find((x) => x.id === a.invoice_id);
      if (i) this.inv.settle(i, -a.amount_minor);
    }
    Object.assign(p, {
      status: 'reversed',
      reversed_reason: reason,
      reversed_by: 'usr-owner',
      reversed_at: new Date().toISOString(),
    });
    return p;
  }

  list(f: PaymentFilters, limit = 25, cursor?: string): ListResponse<PaymentSummary> {
    const q = f.q?.trim().toLowerCase();
    const all = this.payments
      .filter((p) => !f.student_id || p.student_id === f.student_id)
      .filter((p) => !f.invoice_id || p.allocations.some((a) => a.invoice_id === f.invoice_id))
      .filter((p) => !f.mode || p.mode === f.mode)
      .filter((p) => !f.status || p.status === f.status)
      .filter((p) => !f.from || p.paid_at.slice(0, 10) >= f.from)
      .filter((p) => !f.to || p.paid_at.slice(0, 10) <= f.to)
      .filter(
        (p) =>
          !q ||
          p.receipt_no.toLowerCase().startsWith(q) ||
          p.student_name.toLowerCase().includes(q) ||
          p.admission_no.toLowerCase().startsWith(q),
      )
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at) || b.id.localeCompare(a.id));
    const start = Number(cursor ?? 0);
    const more = start + limit < all.length;
    return {
      data: all
        .slice(start, start + limit)
        .map(
          ({
            payer_guardian_id: _g,
            payer_name: _n,
            received_by: _r,
            notes: _o,
            reversed_reason: _rr,
            reversed_by: _rb,
            reversed_at: _ra,
            credit_minor: _c,
            allocations: _a,
            ...s
          }) => s,
        ),
      meta: { has_more: more, next_cursor: more ? String(start + limit) : undefined, limit },
    };
  }

  // ── Ledgers ─────────────────────────────────────────────────────────────
  studentLedger(id: string): Ledger {
    return this.ledger([this.studentOr404(id)]);
  }

  familyLedger(guardianId: string): Ledger {
    const fam = Number(guardianId.replace('gdn-', '')) - 1;
    const kids = this.inv.students.filter((s) => s.family === fam);
    if (!kids.length) throw fail(404, 'not_found', 'Guardian not found.');
    return this.ledger(kids);
  }

  private ledger(students: RosterStudent[]): Ledger {
    const ids = new Set(students.map((s) => s.id));
    const rows: Omit<LedgerEntry, 'balance_minor'>[] = [];
    for (const i of this.inv.invoices.filter((x) => ids.has(x.student_id))) {
      const base = { student_id: i.student_id, ref_id: i.id, ref: i.number };
      rows.push({
        ...base,
        at: `${i.issue_date}T00:00:00Z`,
        kind: 'invoice',
        detail: i.period_label,
        debit_minor: i.net_minor,
        credit_minor: 0,
      });
      if (i.status === 'void')
        rows.push({
          ...base,
          at: i.voided_at ?? `${i.issue_date}T01:00:00Z`,
          kind: 'invoice_void',
          detail: i.voided_reason ?? 'Voided',
          debit_minor: 0,
          credit_minor: i.net_minor,
        });
    }
    let credit = 0;
    for (const p of this.payments.filter((x) => ids.has(x.student_id))) {
      const base = { student_id: p.student_id, ref_id: p.id, ref: p.receipt_no };
      rows.push({
        ...base,
        at: p.paid_at,
        kind: 'payment',
        detail: p.mode,
        debit_minor: 0,
        credit_minor: p.amount_minor,
      });
      if (p.status === 'reversed')
        rows.push({
          ...base,
          at: p.reversed_at!,
          kind: 'payment_reversal',
          detail: p.reversed_reason ?? 'Reversed',
          debit_minor: p.amount_minor,
          credit_minor: 0,
        });
      else credit += p.credit_minor;
    }
    rows.sort((a, b) => a.at.localeCompare(b.at));
    let bal = 0;
    const entries = rows.map((r) => ({
      ...r,
      balance_minor: (bal += r.debit_minor - r.credit_minor),
    }));
    return {
      students: students.map((s) => ({
        id: s.id,
        full_name: s.full_name,
        admission_no: s.admission_no,
      })),
      entries,
      balance_minor: bal,
      available_credit_minor: credit,
    };
  }

  // ── Defaulters ──────────────────────────────────────────────────────────
  /** Counts the students a reminder run reaches (the demo sends nothing). */
  sendReminders(r: ReminderRequest): ReminderResult {
    const out: ReminderResult = {
      kind: r.kind,
      students: 0,
      invoices: 0,
      balance_minor: 0,
      dry_run: !!r.dry_run,
    };
    const today = todayIso();
    const to = new Date(Date.UTC(1970, 0, day(today) + (r.within_days ?? 3)))
      .toISOString()
      .slice(0, 10);
    const minDays = Math.max(1, r.min_days ?? 1);
    const seen = new Set<string>();
    for (const i of this.inv.invoices) {
      if (i.status === 'void' || i.balance_minor <= 0) continue;
      const hit =
        r.kind === 'due'
          ? i.due_date >= today && i.due_date <= to
          : day(today) - day(i.due_date) >= minDays;
      if (!hit || (r.academic_year_id && i.academic_year_id !== r.academic_year_id)) continue;
      const s = this.inv.student(i.student_id);
      if (!s || (r.student_ids?.length && !r.student_ids.includes(s.id))) continue;
      if (
        (r.class_id && s.class_id !== r.class_id) ||
        (r.section_id && s.section_id !== r.section_id)
      )
        continue;
      seen.add(s.id);
      out.invoices++;
      out.balance_minor += i.balance_minor;
    }
    out.students = seen.size;
    return out;
  }

  defaulters(f: DefaulterFilters, limit = 25, cursor?: string): ListResponse<Defaulter> {
    const today = todayIso();
    const q = f.q?.trim().toLowerCase();
    const per = new Map<string, Invoice[]>();
    for (const i of this.inv.invoices) {
      if (!isOverdue(i, today)) continue;
      if (f.academic_year_id && i.academic_year_id !== f.academic_year_id) continue;
      per.set(i.student_id, [...(per.get(i.student_id) ?? []), i]);
    }
    const all: Defaulter[] = [];
    for (const [sid, list] of per) {
      const s = this.inv.student(sid)!;
      if (f.class_id && s.class_id !== f.class_id) continue;
      if (f.section_id && s.section_id !== f.section_id) continue;
      if (
        q &&
        !s.full_name.toLowerCase().includes(q) &&
        !s.admission_no.toLowerCase().startsWith(q)
      )
        continue;
      const oldest = list.map((i) => i.due_date).sort()[0];
      const days = day(today) - day(oldest);
      if (days < (f.min_days ?? 0)) continue;
      const g = this.guardian(s);
      all.push({
        student_id: s.id,
        full_name: s.full_name,
        admission_no: s.admission_no,
        branch_id: 'b-main',
        class_name: this.inv.fees.classes().find((c) => c.id === s.class_id)?.name ?? null,
        section_name: DEMO_SECTIONS.find((x) => x.id === s.section_id)?.name ?? null,
        guardian_name: g.full_name,
        guardian_phone: g.phone,
        overdue_minor: list.reduce((a, i) => a + i.balance_minor, 0),
        oldest_due_date: oldest,
        days_overdue: days,
        invoices: list.length,
      });
    }
    all.sort(
      (a, b) =>
        a.oldest_due_date.localeCompare(b.oldest_due_date) ||
        a.student_id.localeCompare(b.student_id),
    );
    const start = Number(cursor ?? 0);
    const more = start + limit < all.length;
    return {
      data: all.slice(start, start + limit),
      meta: {
        has_more: more,
        next_cursor: more ? String(start + limit) : undefined,
        limit,
        ...(start ? {} : { total: all.length }),
      },
    };
  }

  // ── Dashboard ───────────────────────────────────────────────────────────
  accountantDashboard(): AccountantDashboard {
    const today = todayIso();
    const month = today.slice(0, 7);
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    const lastMonth = d.toISOString().slice(0, 7);
    const done = this.payments.filter((p) => p.status === 'completed');
    const local = (p: Payment) => p.paid_at.slice(0, 10);
    const sum = (list: Payment[]) => list.reduce((a, p) => a + p.amount_minor, 0);
    const todays = done.filter((p) => local(p) === today);
    const modes = new Map<PaymentMode, { amount_minor: number; payments: number }>();
    for (const p of todays) {
      const m = modes.get(p.mode) ?? { amount_minor: 0, payments: 0 };
      m.amount_minor += p.amount_minor;
      m.payments++;
      modes.set(p.mode, m);
    }
    const ageing: FeeAgeing = {
      outstanding_minor: 0,
      current_minor: 0,
      d1_30_minor: 0,
      d31_60_minor: 0,
      d61_90_minor: 0,
      d90_plus_minor: 0,
    };
    for (const i of this.inv.invoices.filter(open)) {
      const late = day(today) - day(i.due_date);
      ageing.outstanding_minor += i.balance_minor;
      const k =
        late <= 0
          ? 'current_minor'
          : late <= 30
            ? 'd1_30_minor'
            : late <= 60
              ? 'd31_60_minor'
              : late <= 90
                ? 'd61_90_minor'
                : 'd90_plus_minor';
      ageing[k] += i.balance_minor;
    }
    return {
      as_of: today,
      today: {
        total_minor: sum(todays),
        payments: todays.length,
        by_mode: [...modes]
          .map(([mode, v]) => ({ mode, ...v }))
          .sort((a, b) => b.amount_minor - a.amount_minor),
      },
      this_month_minor: sum(done.filter((p) => local(p).startsWith(month))),
      last_month_minor: sum(done.filter((p) => local(p).startsWith(lastMonth))),
      billed_this_month_minor: this.inv.invoices
        .filter((i) => i.status !== 'void' && i.issue_date.startsWith(month))
        .reduce((a, i) => a + i.net_minor, 0),
      ageing,
      defaulters: this.defaulters({}, 100)
        .data.sort((a, b) => b.overdue_minor - a.overdue_minor)
        .slice(0, 5)
        .map(
          ({ class_name: _c, section_name: _s, guardian_name: _g, guardian_phone: _p, ...x }) => x,
        ),
      recent_payments: [...this.payments]
        .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
        .slice(0, 8)
        .map((p) => ({
          id: p.id,
          student_id: p.student_id,
          student_name: p.student_name,
          receipt_no: p.receipt_no,
          amount_minor: p.amount_minor,
          mode: p.mode,
          paid_at: p.paid_at,
          status: p.status,
        })),
      currency: 'PKR',
    };
  }
}
