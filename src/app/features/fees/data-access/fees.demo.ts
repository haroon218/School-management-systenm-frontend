import { HttpErrorResponse } from '@angular/common/http';
import {
  type ClassOption,
  type DiscountStatus,
  type DiscountType,
  type DiscountTypeInput,
  type FeeHead,
  type FeeHeadInput,
  type FeeLineInput,
  type FeeStructure,
  type FeeStructureCreate,
  type FeeStructureSummary,
  type Frequency,
  type InstallmentPlan,
  type InstallmentPlanInput,
  normCategory,
  splitInstallments,
  type StudentDiscount,
  type StudentDiscountCreate,
  type StudentOption,
  timesPerYear,
} from './fees.models';

const fail = (status: number, code: string, detail: string, field?: string) =>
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

let seq = 1200;
const nid = (p: string) => `${p}-${++seq}`;
const now = () => new Date().toISOString();

/** Same class IDs as the academics/students demos. */
const CLASSES: ClassOption[] = [
  ['cls-nur', 'Nursery'],
  ['cls-prep', 'Prep'],
  ['cls-1', 'Class 1'],
  ['cls-2', 'Class 2'],
  ['cls-3', 'Class 3'],
  ['cls-4', 'Class 4'],
  ['cls-5', 'Class 5'],
  ['cls-6', 'Class 6'],
].map(([id, name], i) => ({ id, name, sort: i + 1 }));

const YEARS: Record<string, { start: string; end: string; closed: boolean; terms: number }> = {
  'y-2627': { start: '2026-04-01', end: '2027-03-31', closed: false, terms: 3 },
  'y-2526': { start: '2025-04-01', end: '2026-03-31', closed: true, terms: 3 },
};

const STANDARD: [string, string, Frequency][] = [
  ['TUITION', 'Tuition fee', 'monthly'],
  ['ADMISSION', 'Admission fee', 'one_time'],
  ['ANNUAL', 'Annual charges', 'yearly'],
  ['EXAM', 'Examination fee', 'term'],
  ['LAB', 'Lab fee', 'yearly'],
  ['COMPUTER', 'Computer fee', 'monthly'],
  ['TRANSPORT', 'Transport fee', 'monthly'],
  ['SECURITY', 'Security deposit', 'one_time'],
  ['MISC', 'Miscellaneous', 'one_time'],
];

const STUDENTS: StudentOption[] = [
  ['stu-1', 'Ahmed Khan', 'GGS-01000', 'Nursery A'],
  ['stu-5', 'Ali Malik', 'GGS-01004', 'Class 1 A'],
  ['stu-9', 'Hassan Qureshi', 'GGS-01008', 'Class 2 A'],
  ['stu-12', 'Zara Butt', 'GGS-01011', 'Class 3 A'],
  ['stu-18', 'Usman Sheikh', 'GGS-01017', 'Class 4 A'],
  ['stu-22', 'Ayesha Raza', 'GGS-01021', 'Class 5 A'],
  ['stu-30', 'Hamza Chaudhry', 'GGS-01029', 'Class 6 A'],
  ['stu-33', 'Fatima Iqbal', 'GGS-01032', 'Class 5 B'],
].map(([id, full_name, admission_no, class_label]) => ({
  id,
  full_name,
  admission_no,
  class_label,
}));

type StoredStructure = Omit<FeeStructure, 'lines' | 'annual_total_minor' | 'line_count'> & {
  lines: FeeLineInput[];
};

export class FeesDemoBackend {
  heads: FeeHead[] = [];
  structures: StoredStructure[] = [];
  plans: InstallmentPlan[] = [];
  types: DiscountType[] = [];
  discounts: StudentDiscount[] = [];

  constructor() {
    // Six of the standard heads are in use; the rest can be added with "Add standard heads".
    STANDARD.slice(0, 6).forEach(([code, name, frequency], i) =>
      this.heads.push(this.makeHead({ code, name, frequency, sort: i + 1 })),
    );
    const head = (code: string) => this.heads.find((h) => h.code === code)!.id;
    for (const year of ['y-2526', 'y-2627']) {
      const bump = year === 'y-2627' ? 1.1 : 1;
      CLASSES.forEach((c, i) => {
        const tuition = Math.round((4000 + i * 500) * bump) * 100;
        const lines: FeeLineInput[] = [
          {
            fee_head_id: head('TUITION'),
            amount_minor: tuition,
            frequency: 'monthly',
            applicable_months: [],
            due_day: 10,
          },
          {
            fee_head_id: head('ANNUAL'),
            amount_minor: Math.round(6000 * bump) * 100,
            frequency: 'yearly',
            applicable_months: [],
          },
          {
            fee_head_id: head('EXAM'),
            amount_minor: Math.round(1500 * bump) * 100,
            frequency: 'term',
            applicable_months: [],
          },
          {
            fee_head_id: head('ADMISSION'),
            amount_minor: 15000_00,
            frequency: 'one_time',
            applicable_months: [],
          },
        ];
        if (i >= 4)
          lines.push({
            fee_head_id: head('LAB'),
            amount_minor: 3000_00,
            frequency: 'yearly',
            applicable_months: [],
          });
        if (i >= 3)
          lines.push({
            fee_head_id: head('COMPUTER'),
            amount_minor: 800_00,
            frequency: 'monthly',
            applicable_months: [],
          });
        const s = this.addStructure({
          branch_id: 'b-main',
          academic_year_id: year,
          class_id: c.id,
          name: `${c.name} ${year === 'y-2627' ? '2026–27' : '2025–26'}`,
          lines,
        });
        if (year === 'y-2627' && i >= 2) this.seedPlans(s.id);
      });
    }
    // A category variant: new admissions in Class 1 pay a lower admission fee.
    const base = this.structures.find(
      (s) => s.class_id === 'cls-1' && s.academic_year_id === 'y-2627',
    )!;
    this.addStructure({
      branch_id: 'b-main',
      academic_year_id: 'y-2627',
      class_id: 'cls-1',
      student_category: 'staff_child',
      name: 'Class 1 — staff children',
      lines: base.lines.map((l) =>
        l.fee_head_id === head('TUITION')
          ? { ...l, amount_minor: Math.round(l.amount_minor / 2) }
          : l,
      ),
    });

    const t = (over: Partial<DiscountType>) => {
      const d: DiscountType = {
        id: nid('dt'),
        name: '',
        code: '',
        kind: 'percentage',
        percent: null,
        amount_minor: null,
        applies_to_fee_head_ids: [],
        max_amount_minor: null,
        rule: 'manual',
        rule_config: null,
        requires_approval: true,
        is_active: true,
        created_at: now(),
        updated_at: now(),
        ...over,
      };
      this.types.push(d);
      return d;
    };
    t({
      name: 'Sibling discount',
      code: 'SIBLING',
      rule: 'sibling',
      rule_config: { '2': 10, '3': 15 },
      applies_to_fee_head_ids: [head('TUITION')],
      requires_approval: false,
    });
    t({
      name: 'Staff child',
      code: 'STAFF',
      rule: 'staff_child',
      percent: 50,
      applies_to_fee_head_ids: [head('TUITION')],
      requires_approval: false,
    });
    const merit = t({
      name: 'Merit scholarship',
      code: 'MERIT',
      percent: 25,
      applies_to_fee_head_ids: [head('TUITION')],
    });
    const hardship = t({
      name: 'Hardship support',
      code: 'HARDSHIP',
      kind: 'fixed',
      amount_minor: 1500_00,
      max_amount_minor: 1500_00,
    });
    t({
      name: 'Early bird',
      code: 'EARLY',
      rule: 'early_payment',
      percent: 2,
      rule_config: { days_before_due: 7 },
      requires_approval: false,
      is_active: false,
    });

    const grant = (
      stu: StudentOption,
      type: DiscountType,
      status: DiscountStatus,
      reason: string,
      percent?: number,
    ) =>
      this.discounts.push({
        id: nid('sd'),
        student_id: stu.id,
        student_name: stu.full_name,
        admission_no: stu.admission_no,
        branch_id: 'b-main',
        discount_type_id: type.id,
        discount_name: type.name,
        kind: type.kind,
        academic_year_id: 'y-2627',
        percent: type.kind === 'percentage' ? (percent ?? type.percent) : null,
        amount_minor: type.kind === 'fixed' ? type.amount_minor : null,
        valid_from: '2026-04-01',
        valid_to: null,
        reason,
        status,
        requested_by: 'usr-acc',
        decided_by: status === 'pending' ? null : 'usr-owner',
        decided_at: status === 'pending' ? null : '2026-05-02T10:00:00Z',
        decision_note: status === 'rejected' ? 'Results not yet verified.' : null,
        created_at: '2026-05-01T09:00:00Z',
      });
    grant(STUDENTS[3], merit, 'approved', 'Topped Class 2 finals with 96%.');
    grant(STUDENTS[5], merit, 'pending', 'Position holder in the district science fair.', 30);
    grant(STUDENTS[1], hardship, 'pending', 'Father’s business closed; mother requested support.');
    grant(STUDENTS[6], hardship, 'rejected', 'Requested by guardian.');
  }

  // ── Heads ───────────────────────────────────────────────────────────────
  private makeHead(i: FeeHeadInput & { code: string; name: string }): FeeHead {
    return {
      id: nid('fh'),
      name: i.name,
      code: i.code,
      frequency: i.frequency ?? 'monthly',
      is_refundable: i.is_refundable ?? i.code === 'SECURITY',
      is_taxable: i.is_taxable ?? false,
      sort: i.sort ?? this.heads.length + 1,
      created_at: now(),
      updated_at: now(),
    };
  }

  listHeads(): FeeHead[] {
    return [...this.heads].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  }

  saveHead(id: string | null, i: FeeHeadInput): FeeHead {
    const code = i.code
      ?.trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    if (code && this.heads.some((h) => h.code === code && h.id !== id))
      throw fail(409, 'fee_head_code_taken', 'Another fee head already uses this code.', 'code');
    if (!id) {
      if (!i.name?.trim()) throw fail(422, 'required', 'Name is required.', 'name');
      if (!code) throw fail(422, 'required', 'Code is required.', 'code');
      const h = this.makeHead({ ...i, name: i.name.trim(), code });
      this.heads.push(h);
      return h;
    }
    const h = this.heads.find((x) => x.id === id)!;
    Object.assign(h, { ...i, ...(code ? { code } : {}), updated_at: now() });
    return h;
  }

  deleteHead(id: string): void {
    if (this.structures.some((s) => s.lines.some((l) => l.fee_head_id === id)))
      throw fail(
        409,
        'fee_head_in_use',
        'This fee head is used by fee structures; remove it from them first.',
      );
    this.heads = this.heads.filter((h) => h.id !== id);
  }

  addDefaultHeads(): FeeHead[] {
    for (const [code, name, frequency] of STANDARD)
      if (!this.heads.some((h) => h.code === code))
        this.heads.push(this.makeHead({ code, name, frequency }));
    return this.listHeads();
  }

  // ── Structures ──────────────────────────────────────────────────────────
  classes(): ClassOption[] {
    return CLASSES;
  }

  private open(yearId: string): void {
    if (YEARS[yearId]?.closed)
      throw fail(422, 'year_closed', 'This academic year is closed; its fee setup can’t change.');
  }

  private addStructure(i: FeeStructureCreate): StoredStructure {
    const s: StoredStructure = {
      id: nid('fs'),
      branch_id: i.branch_id,
      academic_year_id: i.academic_year_id,
      class_id: i.class_id,
      class_name: CLASSES.find((c) => c.id === i.class_id)?.name ?? '',
      student_category: i.student_category ? normCategory(i.student_category) : null,
      name: i.name,
      is_active: i.is_active ?? true,
      created_at: now(),
      updated_at: now(),
      installment_plans: [],
      lines: (i.lines ?? []).map((l) => this.normLine(l)),
    };
    this.structures.push(s);
    return s;
  }

  private normLine(l: FeeLineInput): FeeLineInput {
    const h = this.heads.find((x) => x.id === l.fee_head_id);
    if (!h) throw fail(422, 'exists', 'Fee head not found.', 'lines');
    if (l.amount_minor < 0) throw fail(422, 'min', 'Amounts can’t be negative.', 'lines');
    return {
      ...l,
      frequency: l.frequency ?? h.frequency,
      applicable_months: l.applicable_months ?? [],
    };
  }

  listStructures(f: {
    academic_year_id?: string;
    class_id?: string;
    branch_id?: string;
  }): FeeStructureSummary[] {
    return this.structures
      .filter((s) => !f.academic_year_id || s.academic_year_id === f.academic_year_id)
      .filter((s) => !f.class_id || s.class_id === f.class_id)
      .filter((s) => !f.branch_id || s.branch_id === f.branch_id)
      .map((s) => this.summary(s));
  }

  getStructure(id: string): FeeStructure {
    const s = this.structures.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Fee structure not found.');
    const terms = YEARS[s.academic_year_id]?.terms ?? 1;
    const lines = s.lines.map((l, i) => {
      const h = this.heads.find((x) => x.id === l.fee_head_id)!;
      const freq = l.frequency ?? h.frequency;
      return {
        ...l,
        id: `${s.id}-l${i}`,
        fee_head_name: h.name,
        fee_head_code: h.code,
        frequency: freq,
        applicable_months: l.applicable_months ?? [],
        annual_minor: l.amount_minor * timesPerYear(freq, l.applicable_months, terms),
      };
    });
    const total = lines.reduce((a, l) => a + l.annual_minor, 0);
    return {
      ...this.summary(s),
      annual_total_minor: total,
      lines,
      installment_plans: this.plans
        .filter((p) => p.fee_structure_id === s.id)
        .map((p) => ({ ...p, installments: this.amounts(p, total) })),
    };
  }

  createStructure(i: FeeStructureCreate): FeeStructure {
    this.open(i.academic_year_id);
    const cat = i.student_category ? normCategory(i.student_category) : null;
    if (
      this.structures.some(
        (s) =>
          s.academic_year_id === i.academic_year_id &&
          s.class_id === i.class_id &&
          s.student_category === cat,
      )
    )
      throw fail(
        409,
        'fee_structure_exists',
        'This class already has a fee structure for this year and category.',
      );
    return this.getStructure(this.addStructure(i).id);
  }

  updateStructure(
    id: string,
    patch: { name?: string; student_category?: string; is_active?: boolean },
  ): FeeStructure {
    const s = this.structures.find((x) => x.id === id)!;
    this.open(s.academic_year_id);
    if (patch.name !== undefined) s.name = patch.name;
    if (patch.is_active !== undefined) s.is_active = patch.is_active;
    if (patch.student_category !== undefined)
      s.student_category = normCategory(patch.student_category) || null;
    s.updated_at = now();
    return this.getStructure(id);
  }

  replaceLines(id: string, lines: FeeLineInput[]): FeeStructure {
    const s = this.structures.find((x) => x.id === id)!;
    this.open(s.academic_year_id);
    s.lines = lines.map((l) => this.normLine(l));
    s.updated_at = now();
    return this.getStructure(id);
  }

  deleteStructure(id: string): void {
    const s = this.structures.find((x) => x.id === id)!;
    this.open(s.academic_year_id);
    this.structures = this.structures.filter((x) => x.id !== id);
    this.plans = this.plans.filter((p) => p.fee_structure_id !== id);
  }

  // ── Installment plans ───────────────────────────────────────────────────
  private seedPlans(structureId: string): void {
    this.plans.push(
      {
        id: nid('ip'),
        fee_structure_id: structureId,
        name: 'Quarterly',
        is_default: true,
        installments: [
          ['Q1', '2026-04-10', 25],
          ['Q2', '2026-07-10', 25],
          ['Q3', '2026-10-10', 25],
          ['Q4', '2027-01-10', 25],
        ].map(([label, due_date, percent], i) => ({
          seq: i + 1,
          label: label as string,
          due_date: due_date as string,
          percent: percent as number,
          amount_minor: 0,
        })),
        created_at: now(),
        updated_at: now(),
      },
      {
        id: nid('ip'),
        fee_structure_id: structureId,
        name: 'Two halves',
        is_default: false,
        installments: [
          { seq: 1, label: 'First half', due_date: '2026-04-15', percent: 50, amount_minor: 0 },
          { seq: 2, label: 'Second half', due_date: '2026-10-15', percent: 50, amount_minor: 0 },
        ],
        created_at: now(),
        updated_at: now(),
      },
    );
  }

  private amounts(p: InstallmentPlan, total: number) {
    const split = splitInstallments(
      total,
      p.installments.map((i) => i.percent),
    );
    return p.installments.map((i, k) => ({ ...i, amount_minor: split[k] }));
  }

  private checkPlanInput(s: StoredStructure, i: InstallmentPlanInput, id: string | null): void {
    const y = YEARS[s.academic_year_id];
    const sum = i.installments.reduce((a, r) => a + Math.round(r.percent * 100), 0);
    if (sum !== 10000)
      throw fail(422, 'percent_total', 'Percentages must add up to exactly 100.', 'installments');
    if (y && i.installments.some((r) => r.due_date < y.start || r.due_date > y.end))
      throw fail(
        422,
        'due_date_range',
        'Due dates must fall inside the academic year.',
        'installments',
      );
    if (
      this.plans.some(
        (p) =>
          p.fee_structure_id === s.id &&
          p.name.toLowerCase() === i.name.trim().toLowerCase() &&
          p.id !== id,
      )
    )
      throw fail(
        409,
        'installment_plan_exists',
        'This structure already has a plan with this name.',
        'name',
      );
  }

  savePlan(
    structureId: string | null,
    planId: string | null,
    i: InstallmentPlanInput,
  ): InstallmentPlan {
    const p0 = planId ? this.plans.find((p) => p.id === planId)! : null;
    const s = this.structures.find((x) => x.id === (structureId ?? p0!.fee_structure_id))!;
    this.open(s.academic_year_id);
    this.checkPlanInput(s, i, planId);
    if (i.is_default)
      this.plans.filter((p) => p.fee_structure_id === s.id).forEach((p) => (p.is_default = false));
    const installments = i.installments.map((r, k) => ({ ...r, seq: k + 1, amount_minor: 0 }));
    const p: InstallmentPlan = p0
      ? Object.assign(p0, {
          name: i.name.trim(),
          is_default: i.is_default,
          installments,
          updated_at: now(),
        })
      : {
          id: nid('ip'),
          fee_structure_id: s.id,
          name: i.name.trim(),
          is_default: i.is_default || !this.plans.some((x) => x.fee_structure_id === s.id),
          installments,
          created_at: now(),
          updated_at: now(),
        };
    if (!p0) this.plans.push(p);
    return this.getStructure(s.id).installment_plans.find((x) => x.id === p.id)!;
  }

  deletePlan(id: string): void {
    const p = this.plans.find((x) => x.id === id)!;
    this.open(this.structures.find((s) => s.id === p.fee_structure_id)!.academic_year_id);
    this.plans = this.plans.filter((x) => x.id !== id);
  }

  // ── Discount types ──────────────────────────────────────────────────────
  listTypes(): DiscountType[] {
    return this.types;
  }

  saveType(id: string | null, i: DiscountTypeInput): DiscountType {
    const code = i.code
      ?.trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    if (code && this.types.some((t) => t.code === code && t.id !== id))
      throw fail(
        409,
        'discount_code_taken',
        'Another discount type already uses this code.',
        'code',
      );
    const kind = i.kind ?? (id ? this.types.find((t) => t.id === id)!.kind : 'percentage');
    const rule = i.rule ?? (id ? this.types.find((t) => t.id === id)!.rule : 'manual');
    if (
      rule !== 'sibling' &&
      kind === 'percentage' &&
      i.percent !== undefined &&
      (i.percent <= 0 || i.percent > 100)
    )
      throw fail(422, 'range', 'Percent must be between 0.01 and 100.', 'percent');
    const fields = {
      ...i,
      ...(code ? { code } : {}),
      max_amount_minor: i.max_amount_minor === 0 ? null : (i.max_amount_minor ?? undefined),
    };
    if (!id) {
      const t: DiscountType = {
        id: nid('dt'),
        name: i.name ?? '',
        code: code ?? '',
        kind,
        percent: null,
        amount_minor: null,
        applies_to_fee_head_ids: [],
        max_amount_minor: null,
        rule,
        rule_config: null,
        requires_approval: true,
        is_active: true,
        created_at: now(),
        updated_at: now(),
      };
      Object.assign(
        t,
        Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
      );
      this.types.push(t);
      return t;
    }
    const t = this.types.find((x) => x.id === id)!;
    Object.assign(
      t,
      Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
      { updated_at: now() },
    );
    if (t.kind === 'percentage') t.amount_minor = null;
    else t.percent = null;
    return t;
  }

  deleteType(id: string): void {
    if (
      this.discounts.some(
        (d) => d.discount_type_id === id && (d.status === 'pending' || d.status === 'approved'),
      )
    )
      throw fail(
        409,
        'discount_type_in_use',
        'Students have live discounts of this type; revoke them or deactivate the type.',
      );
    this.types = this.types.filter((t) => t.id !== id);
  }

  // ── Student discounts ───────────────────────────────────────────────────
  listDiscounts(f: {
    status?: string;
    academic_year_id?: string;
    student_id?: string;
  }): StudentDiscount[] {
    return this.discounts
      .filter((d) => !f.status || d.status === f.status)
      .filter((d) => !f.academic_year_id || d.academic_year_id === f.academic_year_id)
      .filter((d) => !f.student_id || d.student_id === f.student_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  searchStudents(q: string): StudentOption[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter(
      (s) => s.full_name.toLowerCase().includes(t) || s.admission_no.toLowerCase().includes(t),
    );
  }

  grant(i: StudentDiscountCreate, canApprove: boolean): StudentDiscount {
    const t = this.types.find((x) => x.id === i.discount_type_id)!;
    if (t.rule !== 'manual')
      throw fail(422, 'discount_not_manual', 'Rule-based discounts apply automatically.');
    if (!t.is_active) throw fail(422, 'discount_inactive', 'This discount type is inactive.');
    if (
      this.discounts.some(
        (d) =>
          d.student_id === i.student_id &&
          d.discount_type_id === t.id &&
          d.academic_year_id === i.academic_year_id &&
          (d.status === 'pending' || d.status === 'approved'),
      )
    )
      throw fail(
        409,
        'discount_exists',
        'The student already has this discount (pending or approved) for the year.',
      );
    const stu = STUDENTS.find((s) => s.id === i.student_id) ?? {
      full_name: 'Student',
      admission_no: '',
    };
    const auto = !t.requires_approval || canApprove;
    const d: StudentDiscount = {
      id: nid('sd'),
      student_id: i.student_id,
      student_name: stu.full_name,
      admission_no: stu.admission_no,
      branch_id: 'b-main',
      discount_type_id: t.id,
      discount_name: t.name,
      kind: t.kind,
      academic_year_id: i.academic_year_id,
      percent: t.kind === 'percentage' ? (i.percent ?? t.percent) : null,
      amount_minor: t.kind === 'fixed' ? (i.amount_minor ?? t.amount_minor) : null,
      valid_from: i.valid_from ?? YEARS[i.academic_year_id]?.start ?? '2026-04-01',
      valid_to: i.valid_to ?? null,
      reason: i.reason,
      status: auto ? 'approved' : 'pending',
      requested_by: 'usr-owner',
      decided_by: auto ? 'usr-owner' : null,
      decided_at: auto ? now() : null,
      decision_note: null,
      created_at: now(),
    };
    this.discounts.push(d);
    return d;
  }

  decide(id: string, action: 'approve' | 'reject' | 'revoke', note?: string): StudentDiscount {
    const d = this.discounts.find((x) => x.id === id)!;
    const ok =
      action === 'revoke'
        ? d.status === 'pending' || d.status === 'approved'
        : d.status === 'pending';
    if (!ok) throw fail(409, 'discount_already_decided', 'This discount is no longer pending.');
    const to: Record<string, DiscountStatus> = {
      approve: 'approved',
      reject: 'rejected',
      revoke: 'revoked',
    };
    Object.assign(d, {
      status: to[action],
      decided_by: 'usr-owner',
      decided_at: now(),
      decision_note: note || null,
    });
    return d;
  }

  private summary(s: StoredStructure): FeeStructureSummary {
    const { lines, installment_plans: _p, ...rest } = s;
    return { ...rest, line_count: lines.length };
  }
}
