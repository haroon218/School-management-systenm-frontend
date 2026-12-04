import { HttpErrorResponse } from '@angular/common/http';
import type { ListResponse } from '../../../core/http/api.models';
import type { FeesDemoBackend } from './fees.demo';
import { splitInstallments } from './fees.models';
import {
  type BatchPreview,
  type BatchRequest,
  type Invoice,
  type InvoiceBatch,
  type InvoiceLine,
  type InvoicePeriod,
  type InvoiceSummary,
  type SectionOption,
  type Skipped,
  type YearDates,
  fineTotal,
  isOverdue,
  monthsBetween,
  todayIso,
} from './invoices.models';

export const fail = (status: number, code: string, detail: string, field?: string) =>
  new HttpErrorResponse({
    status,
    error: {
      type: '',
      title: detail,
      status,
      code,
      detail,
      ...(field ? { errors: [{ field, code, message: detail }] } : {}),
    },
  });

let seq = 3000;
const nid = (p: string) => `${p}-${++seq}`;
const now = () => new Date().toISOString();

export const DEMO_YEARS: YearDates[] = [
  { id: 'y-2627', name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31' },
  { id: 'y-2526', name: '2025–26', start_date: '2025-04-01', end_date: '2026-03-31' },
];
const CLOSED = new Set(['y-2526']);

/** Same roster as the students demo: IDs, names, admission numbers, sections and sibling families. */
const CODE: Record<string, string> = {
  'cls-nur': 'nur',
  'cls-prep': 'prep',
  'cls-1': 'c1',
  'cls-2': 'c2',
  'cls-3': 'c3',
  'cls-4': 'c4',
  'cls-5': 'c5',
  'cls-6': 'c6',
};
const CLASS_IDS = Object.keys(CODE);
export const DEMO_SECTIONS: SectionOption[] = CLASS_IDS.flatMap((c, i) =>
  (i < 2 || i === 7 ? ['A'] : ['A', 'B']).map((n) => ({
    id: `sec-${CODE[c]}-${n.toLowerCase()}`,
    class_id: c,
    name: n,
  })),
);
const FIRST_M = [
  'Ahmed',
  'Ali',
  'Hassan',
  'Ibrahim',
  'Musa',
  'Rayan',
  'Saad',
  'Taha',
  'Zayan',
  'Yusuf',
  'Hamza',
  'Umar',
];
const FIRST_F = [
  'Aisha',
  'Fatima',
  'Hira',
  'Inaya',
  'Maryam',
  'Noor',
  'Sana',
  'Zara',
  'Amna',
  'Hafsa',
  'Khadija',
  'Laiba',
];
const LAST = [
  'Khan',
  'Malik',
  'Qureshi',
  'Sheikh',
  'Butt',
  'Chaudhry',
  'Raza',
  'Siddiqui',
  'Iqbal',
  'Hussain',
  'Mirza',
  'Javed',
];

export interface RosterStudent {
  id: string;
  full_name: string;
  admission_no: string;
  class_id: string;
  section_id: string;
  family: number;
  /** 1 for the eldest (first admitted) child of a family, 2 for the next … */
  child_no: number;
}

function roster(): RosterStudent[] {
  const out: RosterStudent[] = [];
  let n = 0;
  let family = 0;
  for (const sec of DEMO_SECTIONS) {
    const count = sec.class_id === 'cls-nur' || sec.class_id === 'cls-prep' ? 2 : 3;
    for (let i = 0; i < count; i++, n++) {
      const sibling = n % 4 === 3 && n > 0;
      const fam = sibling ? family - 1 : family++;
      const female = n % 2 === 1;
      out.push({
        id: `stu-${n + 1}`,
        full_name: `${(female ? FIRST_F : FIRST_M)[(n * 5) % 12]} ${LAST[fam % LAST.length]}`,
        admission_no: `GGS-${String(1000 + n).padStart(5, '0')}`,
        class_id: sec.class_id,
        section_id: sec.id,
        family: fam,
        child_no: out.filter((s) => s.family === fam).length + 1,
      });
    }
  }
  return out;
}

interface Draft {
  structure_id: string;
  due: string;
  lines: InvoiceLine[];
  gross: number;
  discount: number;
  net: number;
}

interface StoredBatch extends InvoiceBatch {
  readyAt: number;
  request: BatchRequest;
}

/** Invoices for demo mode, computed from the fee-setup demo's structures, plans and discounts. */
export class InvoicesDemoBackend {
  readonly students = roster();
  invoices: Invoice[] = [];
  batches: StoredBatch[] = [];
  private number = 0;

  constructor(readonly fees: FeesDemoBackend) {
    this.seed();
  }

  years(): YearDates[] {
    return DEMO_YEARS;
  }

  sections(): SectionOption[] {
    return DEMO_SECTIONS;
  }

  // ── Calculation ─────────────────────────────────────────────────────────
  private label(p: InvoicePeriod): string {
    return p.kind === 'monthly' ? p.month! : `I${p.installment_seq}`;
  }

  private checkPeriod(yearId: string, p: InvoicePeriod): YearDates {
    const y = DEMO_YEARS.find((x) => x.id === yearId)!;
    if (CLOSED.has(yearId)) throw fail(422, 'year_closed', 'This academic year is closed.');
    if (p.kind === 'monthly') {
      if (!p.month) throw fail(422, 'required', 'Choose the month to bill (YYYY-MM).', 'month');
      if (!monthsBetween(y.start_date, y.end_date).includes(p.month))
        throw fail(422, 'in_year', 'The month must fall inside the academic year.', 'month');
    } else if (!p.installment_seq)
      throw fail(422, 'required', 'Choose the installment to bill.', 'installment_seq');
    return y;
  }

  /** What one student would be billed, or the reason they're skipped. */
  private build(s: RosterStudent, yearId: string, p: InvoicePeriod): Draft | string {
    const label = this.label(p);
    if (
      this.invoices.some(
        (i) =>
          i.student_id === s.id &&
          i.academic_year_id === yearId &&
          i.period_label === label &&
          i.status !== 'void',
      )
    )
      return 'already_invoiced';
    const stored = this.fees.structures.find(
      (x) =>
        x.academic_year_id === yearId &&
        x.class_id === s.class_id &&
        !x.student_category &&
        x.is_active,
    );
    if (!stored) return 'no_fee_structure';
    const st = this.fees.getStructure(stored.id);
    const plan = st.installment_plans.find((x) => x.is_default);
    const year = DEMO_YEARS.find((y) => y.id === yearId)!;
    let charges: { head: string; code: string; text: string; amount: number }[] = [];
    let due: string;
    if (p.kind === 'installment') {
      if (!plan) return 'billed_monthly';
      const inst = plan.installments[p.installment_seq! - 1];
      if (!inst) return 'no_such_installment';
      const shares = plan.installments.map((x) => x.percent);
      charges = st.lines.map((l) => ({
        head: l.fee_head_id,
        code: l.fee_head_code,
        text: `${l.fee_head_name} — ${inst.label} (${inst.percent}%)`,
        amount: splitInstallments(l.annual_minor, shares)[p.installment_seq! - 1],
      }));
      due = inst.due_date;
    } else {
      if (plan) return 'billed_by_installment';
      const months = monthsBetween(year.start_date, year.end_date);
      const idx = months.indexOf(p.month!);
      const monthNo = Number(p.month!.slice(5, 7));
      const billedHeads = new Set(
        this.invoices
          .filter(
            (i) => i.student_id === s.id && i.academic_year_id === yearId && i.status !== 'void',
          )
          .flatMap((i) => i.lines.map((l) => l.fee_head_id)),
      );
      for (const l of st.lines) {
        const due =
          l.frequency === 'monthly'
            ? !l.applicable_months.length || l.applicable_months.includes(monthNo)
            : l.frequency === 'quarterly'
              ? idx % 3 === 0
              : l.frequency === 'term'
                ? idx === 0 || idx === 4 || idx === 8
                : !billedHeads.has(l.fee_head_id);
        if (due)
          charges.push({
            head: l.fee_head_id,
            code: l.fee_head_code,
            text: l.fee_head_name,
            amount: l.amount_minor,
          });
      }
      due = p.due_date ?? `${p.month}-10`;
    }
    charges = charges.filter((c) => c.amount > 0);
    if (!charges.length) return 'nothing_due';
    // Discounts: approved manual grants for the student, plus the sibling rule by child number.
    const grants = this.fees.discounts.filter(
      (d) => d.student_id === s.id && d.academic_year_id === yearId && d.status === 'approved',
    );
    const sibling = this.fees.types.find((t) => t.rule === 'sibling' && t.is_active);
    const siblingPct = sibling
      ? Number((sibling.rule_config as Record<string, number>)?.[String(s.child_no)] ?? 0)
      : 0;
    const lines: InvoiceLine[] = charges.map((c) => {
      const parts: { discount_type_id: string; name: string; amount_minor: number }[] = [];
      for (const g of grants) {
        const t = this.fees.types.find((x) => x.id === g.discount_type_id);
        if (t?.applies_to_fee_head_ids.length && !t.applies_to_fee_head_ids.includes(c.head))
          continue;
        const amt =
          g.kind === 'percentage'
            ? Math.floor((c.amount * Math.round((g.percent ?? 0) * 100)) / 10000)
            : Math.min(c.amount, Math.floor((g.amount_minor ?? 0) / 12));
        if (amt > 0)
          parts.push({
            discount_type_id: g.discount_type_id,
            name: g.discount_name,
            amount_minor: amt,
          });
      }
      if (siblingPct && sibling) {
        const amt = Math.floor((c.amount * Math.round(siblingPct * 100)) / 10000);
        if (amt > 0)
          parts.push({ discount_type_id: sibling.id, name: sibling.name, amount_minor: amt });
      }
      const discount = Math.min(
        c.amount,
        parts.reduce((a, x) => a + x.amount_minor, 0),
      );
      return {
        id: nid('il'),
        fee_head_id: c.head,
        fee_head_code: c.code,
        description: c.text,
        gross_minor: c.amount,
        discount_minor: discount,
        net_minor: c.amount - discount,
        discount_breakdown: parts,
      };
    });
    const gross = lines.reduce((a, l) => a + l.gross_minor, 0);
    const discount = lines.reduce((a, l) => a + l.discount_minor, 0);
    return { structure_id: stored.id, due, lines, gross, discount, net: gross - discount };
  }

  private inScope(r: Pick<BatchRequest, 'class_ids' | 'section_ids'>): RosterStudent[] {
    return this.students.filter(
      (s) =>
        (!r.class_ids?.length || r.class_ids.includes(s.class_id)) &&
        (!r.section_ids?.length || r.section_ids.includes(s.section_id)),
    );
  }

  private issue(
    s: RosterStudent,
    yearId: string,
    p: InvoicePeriod,
    d: Draft,
    batchId: string | null,
  ): Invoice {
    const issue = p.issue_date ?? todayIso();
    const inv: Invoice = {
      id: nid('inv'),
      branch_id: 'b-main',
      academic_year_id: yearId,
      student_id: s.id,
      student_name: s.full_name,
      admission_no: s.admission_no,
      batch_id: batchId,
      number: `INV-${String(++this.number).padStart(5, '0')}`,
      period_label: this.label(p),
      issue_date: issue,
      due_date: d.due < issue ? issue : d.due,
      gross_minor: d.gross,
      discount_minor: d.discount,
      fine_minor: 0,
      net_minor: d.net,
      paid_minor: 0,
      balance_minor: d.net,
      status: 'issued',
      created_at: now(),
      enrollment_id: `enr-${s.id}`,
      fee_structure_id: d.structure_id,
      voided_reason: null,
      voided_by: null,
      voided_at: null,
      lines: d.lines,
      fines: [],
    };
    this.invoices.push(inv);
    return inv;
  }

  private seed(): void {
    const year = 'y-2627';
    const today = todayIso();
    const months = monthsBetween('2026-04-01', '2027-03-31').filter((m) => `${m}-01` <= today);
    let k = 0;
    const pay = (inv: Invoice, old: boolean) => {
      k++;
      const r = (k * 37) % 100;
      const share = old ? (r < 85 ? 1 : r < 92 ? 0.5 : 0) : r < 35 ? 1 : r < 45 ? 0.4 : 0;
      if (share) this.settle(inv, Math.round(inv.net_minor * share));
    };
    for (const m of months) {
      const p: InvoicePeriod = { kind: 'monthly', month: m, issue_date: `${m}-01` };
      const batch = this.seedBatch(year, p);
      for (const s of this.students) {
        const d = this.build(s, year, p);
        if (typeof d === 'string') continue;
        pay(this.issue(s, year, p, d, batch.id), m < today.slice(0, 7));
      }
      this.finish(batch);
    }
    const plan = [
      ['2026-04-01', 1],
      ['2026-07-01', 2],
      ['2026-10-01', 3],
    ] as const;
    for (const [issued, n] of plan) {
      if (issued > today) continue;
      const p: InvoicePeriod = { kind: 'installment', installment_seq: n, issue_date: issued };
      const batch = this.seedBatch(year, p);
      for (const s of this.students) {
        const d = this.build(s, year, p);
        if (typeof d === 'string') continue;
        pay(this.issue(s, year, p, d, batch.id), n < 3);
      }
      this.finish(batch);
    }
    // A late fee on a couple of overdue invoices, one of them partly waived.
    const overdue = this.invoices
      .filter((i) => i.balance_minor > 0 && i.due_date < today)
      .sort((a, b) => b.due_date.localeCompare(a.due_date))
      .slice(0, 2);
    overdue.forEach((i, n) => {
      this.addFine(i, 'late_fee', 50000, 'Late fee (policy)');
      if (n === 1) this.addFine(i, 'waiver', 20000, 'Guardian explained the delay');
    });
  }

  private seedBatch(yearId: string, p: InvoicePeriod): StoredBatch {
    const b: StoredBatch = {
      id: nid('ib'),
      branch_id: 'b-main',
      academic_year_id: yearId,
      kind: p.kind,
      period_label: this.label(p),
      issue_date: p.issue_date ?? todayIso(),
      scope: { class_ids: [], section_ids: [] },
      status: 'running',
      total_invoices: 0,
      total_net_minor: 0,
      skipped: [],
      error: null,
      created_by: 'usr-owner',
      created_at: `${p.issue_date ?? todayIso()}T08:00:00Z`,
      finished_at: null,
      readyAt: 0,
      request: { ...p, branch_id: 'b-main', academic_year_id: yearId },
    };
    this.batches.unshift(b);
    return b;
  }

  private finish(b: StoredBatch, skipped: Skipped[] = []): void {
    const mine = this.invoices.filter((i) => i.batch_id === b.id);
    Object.assign(b, {
      status: 'done',
      total_invoices: mine.length,
      total_net_minor: mine.reduce((a, i) => a + i.net_minor, 0),
      skipped,
      finished_at: b.finished_at ?? b.created_at,
    });
  }

  /** Adds (or, negative, removes) a payment amount on an invoice. */
  settle(inv: Invoice, amount: number): void {
    inv.paid_minor += amount;
    this.recalc(inv);
  }

  private addFine(inv: Invoice, kind: 'late_fee' | 'waiver', amount: number, reason: string): void {
    inv.fines.push({
      id: nid('fn'),
      kind,
      amount_minor: amount,
      reason,
      created_by: 'usr-owner',
      created_at: now(),
    });
    this.recalc(inv);
  }

  private recalc(inv: Invoice): void {
    // Like the API: net = gross − discount + fine, balance = net − paid.
    inv.fine_minor = fineTotal(inv.fines);
    inv.net_minor = inv.gross_minor - inv.discount_minor + inv.fine_minor;
    inv.balance_minor = Math.max(0, inv.net_minor - inv.paid_minor);
    if (inv.status !== 'void')
      inv.status =
        inv.balance_minor === 0 ? 'paid' : inv.paid_minor > 0 ? 'partially_paid' : 'issued';
  }

  // ── Batches ─────────────────────────────────────────────────────────────
  previewBatch(r: BatchRequest): BatchPreview {
    this.checkPeriod(r.academic_year_id, r);
    const ens = this.inScope(r);
    const out: BatchPreview = {
      period_label: this.label(r),
      issue_date: r.issue_date ?? todayIso(),
      students: ens.length,
      invoices: 0,
      already_invoiced: 0,
      gross_minor: 0,
      discount_minor: 0,
      net_minor: 0,
      classes: [],
      skipped: [],
    };
    for (const s of ens) {
      const d = this.build(s, r.academic_year_id, r);
      if (typeof d === 'string') {
        if (d === 'already_invoiced') out.already_invoiced++;
        else out.skipped.push({ student_id: s.id, student_name: s.full_name, reason: d });
        continue;
      }
      let c = out.classes.find((x) => x.class_id === s.class_id);
      if (!c)
        out.classes.push(
          (c = {
            class_id: s.class_id,
            invoices: 0,
            gross_minor: 0,
            discount_minor: 0,
            net_minor: 0,
          }),
        );
      c.invoices++;
      c.gross_minor += d.gross;
      c.discount_minor += d.discount;
      c.net_minor += d.net;
      out.invoices++;
      out.gross_minor += d.gross;
      out.discount_minor += d.discount;
      out.net_minor += d.net;
    }
    return out;
  }

  createBatch(r: BatchRequest): InvoiceBatch {
    this.checkPeriod(r.academic_year_id, r);
    const b: StoredBatch = {
      ...this.seedBatch(r.academic_year_id, r),
      status: 'queued',
      scope: { class_ids: r.class_ids ?? [], section_ids: r.section_ids ?? [] },
      created_at: now(),
      readyAt: Date.now() + 1500,
      request: r,
    };
    this.batches[0] = b;
    return this.batchOut(b);
  }

  private batchOut(b: StoredBatch): InvoiceBatch {
    const { readyAt: _r, request: _q, ...out } = b;
    return out;
  }

  /** Polling runs the batch once its time has come. */
  getBatch(id: string): InvoiceBatch {
    const b = this.batches.find((x) => x.id === id);
    if (!b) throw fail(404, 'not_found', 'Invoice batch not found.');
    if (b.status === 'queued') b.status = 'running';
    else if (b.status === 'running' && Date.now() >= b.readyAt) {
      const skipped: Skipped[] = [];
      for (const s of this.inScope(b.request)) {
        const d = this.build(s, b.academic_year_id, b.request);
        if (typeof d === 'string') {
          if (d !== 'already_invoiced')
            skipped.push({ student_id: s.id, student_name: s.full_name, reason: d });
          continue;
        }
        this.issue(s, b.academic_year_id, b.request, d, b.id);
      }
      b.finished_at = now();
      this.finish(b, skipped);
    }
    return this.batchOut(b);
  }

  listBatches(): InvoiceBatch[] {
    return this.batches.slice(0, 50).map((b) => this.batchOut(b));
  }

  // ── Invoices ────────────────────────────────────────────────────────────
  list(
    f: {
      academic_year_id?: string;
      status?: string;
      period?: string;
      q?: string;
      student_id?: string;
      batch_id?: string;
      class_id?: string;
      section_id?: string;
      overdue?: string | boolean;
    },
    limit = 25,
    cursor?: string,
  ): ListResponse<InvoiceSummary> {
    const q = f.q?.trim().toLowerCase();
    const all = this.invoices
      .filter((i) => !f.academic_year_id || i.academic_year_id === f.academic_year_id)
      .filter((i) => !f.status || i.status === f.status)
      .filter((i) => !f.period || i.period_label === f.period)
      .filter((i) => !f.student_id || i.student_id === f.student_id)
      .filter((i) => !f.batch_id || i.batch_id === f.batch_id)
      .filter((i) => {
        if (!f.class_id && !f.section_id) return true;
        const s = this.student(i.student_id);
        return f.section_id ? s?.section_id === f.section_id : s?.class_id === f.class_id;
      })
      .filter((i) => !(f.overdue === true || f.overdue === 'true') || isOverdue(i, todayIso()))
      .filter(
        (i) =>
          !q ||
          i.number.toLowerCase().includes(q) ||
          i.student_name.toLowerCase().includes(q) ||
          i.admission_no.toLowerCase().includes(q),
      )
      .sort((a, b) => b.issue_date.localeCompare(a.issue_date) || b.number.localeCompare(a.number));
    const start = Number(cursor ?? 0);
    const page = all.slice(start, start + limit);
    const more = start + limit < all.length;
    return {
      data: page.map(
        ({
          lines: _l,
          fines: _f,
          enrollment_id: _e,
          fee_structure_id: _s,
          voided_reason: _v,
          voided_by: _b,
          voided_at: _a,
          ...s
        }) => s,
      ),
      meta: { has_more: more, next_cursor: more ? String(start + limit) : undefined, limit },
    };
  }

  get(id: string): Invoice {
    const i = this.invoices.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Invoice not found.');
    return i;
  }

  void(id: string, reason: string): Invoice {
    const i = this.get(id);
    if (i.status === 'void' || i.paid_minor > 0)
      throw fail(
        422,
        'invoice_has_payments',
        'Only unpaid issued invoices can be voided; reverse the payments first.',
      );
    Object.assign(i, {
      status: 'void',
      voided_reason: reason,
      voided_by: 'usr-owner',
      voided_at: now(),
      balance_minor: 0,
    });
    return i;
  }

  /** Rs 500 once on each overdue invoice without a late fee yet (the demo's late-fee policy). */
  applyLateFees(): { as_of: string; invoices: number; total_minor: number } {
    const today = todayIso();
    let n = 0;
    for (const i of this.invoices) {
      if (!isOverdue(i, today) || i.fines.some((f) => f.kind === 'late_fee')) continue;
      this.addFine(i, 'late_fee', 50000, 'Late fee (policy)');
      n++;
    }
    return { as_of: today, invoices: n, total_minor: n * 50000 };
  }

  waiveFine(id: string, amount: number, reason: string): Invoice {
    const i = this.get(id);
    const unpaidFine = Math.min(i.fine_minor, i.balance_minor);
    if (amount <= 0 || amount > unpaidFine)
      throw fail(
        422,
        'max_fine',
        'You can waive at most the unpaid part of the fine.',
        'amount_minor',
      );
    this.addFine(i, 'waiver', amount, reason);
    return i;
  }

  /** Students for the challan / detail lookups. */
  student(id: string): RosterStudent | undefined {
    return this.students.find((s) => s.id === id);
  }
}
