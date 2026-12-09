import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { fromMinor } from '../../../shared/utils/money';
import {
  arrearFor,
  arrearsLabel,
  incrementProblem,
  NIL_COMPONENT,
  periodLabel,
  raiseAmount,
  regularEarnings,
  type ArrearMonth,
  type Increment,
  type IncrementInput,
  type IncrementPreview,
  type IncrementRow,
  contribute,
  schemeProblem,
  type Contribution,
  type ContributionReport,
  type Scheme,
  type SchemeInput,
  type SchemeMember,
  attendanceRulesProblem,
  DEFAULT_ATTENDANCE_RULES,
  dockedHalves,
  hoursLabel,
  overtimePay,
  type AttendanceRules,
  CATEGORY_LABEL,
  categoriesOf,
  csvRows,
  parseAdjustmentRows,
  type AdjustmentImport,
  type AdjustmentInput,
  type AdjustmentRow,
  type RecoveryRow,
  type RunAdjustments,
  computeSalary,
  dayPay,
  fiscalYearLabel,
  fiscalYearOf,
  isBreakdown,
  monthlyTax,
  slabProblem,
  type Loan,
  type LoanInput,
  type TaxCertificate,
  type TaxSlab,
  type TaxTable,
  type EmployeeSalary,
  type MyPayslip,
  type PayAccount,
  type Payslip,
  type PayrollRun,
  type PayrollRunSummary,
  type RunAction,
  type SalaryLine,
  type RegisterFilter,
  type SalaryComponent,
  type SalaryComponentInput,
  type SalaryRegister,
  type SalaryRevision,
  type SalaryRevisionInput,
  type SalaryStructure,
  type SalaryStructureInput,
  type SlipPaymentInput,
  type PayslipOptions,
  type EmailResult,
  DEFAULT_PAYSLIP_OPTIONS,
  type PayMode,
  type Claim,
  type ClaimDecision,
  type ClaimFile,
  type ClaimInput,
  type ClaimPayment,
  type ClaimState,
  type ReceiptLink,
  claimProblem,
} from './payroll.models';

const fail = (status: number, code: string, detail: string, field?: string) =>
  new HttpErrorResponse({
    status,
    error: {
      type: '',
      title: detail,
      status,
      code,
      detail,
      errors: field ? [{ field, code, message: detail }] : undefined,
    },
  });

/** Same names and ids as the staff demo. */
/** The demo month's late, early and overtime marks (P2): Fatima ran late, Hamza stayed on. */
const DEMO_MARKS: Record<string, { late: number; early: number; overtime: number }> = {
  'emp-3': { late: 4, early: 0, overtime: 0 },
  'emp-4': { late: 0, early: 2, overtime: 360 },
};

/** Demo staff with no email address on file (P6): they show up as "no email" when payslips are emailed. */
const NO_EMAIL = new Set(['emp-10', 'emp-12']);
/** Demo leave allowances this year and what some staff used (P6 payslip leave balance). */
const DEMO_LEAVE: { name: string; code: string; allowed: number }[] = [
  { name: 'Casual leave', code: 'CL', allowed: 10 },
  { name: 'Sick leave', code: 'SL', allowed: 8 },
  { name: 'Annual leave', code: 'AL', allowed: 14 },
];
const DEMO_LEAVE_USED: Record<string, Record<string, number>> = {
  'emp-1': { CL: 2, SL: 1 },
  'emp-6': { CL: 4.5 },
  'emp-9': { AL: 5 },
};

/** A claim as the demo keeps it; the state is worked out from the status and its payslip. */
interface StoredClaim extends Omit<Claim, 'state' | 'receipt_count' | 'receipts' | 'run_period'> {
  status: 'submitted' | 'approved' | 'rejected' | 'paid' | 'cancelled';
  slip_id: string | null;
  receipt_ids: string[];
}

const STAFF: [string, string][] = [
  ['Ayesha Khan', 'Senior Teacher'],
  ['Bilal Ahmed', 'Teacher'],
  ['Fatima Noor', 'Teacher'],
  ['Hamza Raza', 'Teacher'],
  ['Mariam Siddiqui', 'Coordinator'],
  ['Usman Tariq', 'Teacher'],
  ['Zainab Ali', 'Teacher'],
  ['Omar Farooq', 'Accountant'],
  ['Sana Malik', 'Principal'],
  ['Kashif Iqbal', 'Lab Assistant'],
  ['Nadia Hussain', 'Teacher'],
  ['Rashid Mehmood', 'Clerk'],
  ['Imtiaz Ali', 'Driver'],
  ['Sadia Parveen', 'Teacher'],
];
const BASICS = [
  9500000, 7000000, 6800000, 6500000, 8500000, 6200000, 6000000, 7500000, 18000000, 4000000,
  6400000, 4200000, 0, 0,
];

let seq = 900;
const nid = (p: string) => `${p}-${++seq}`;

interface StoredRevision extends Omit<SalaryRevision, 'is_current'> {
  employee_id: string;
}

/** In-memory payroll setup API for demo mode; follows the backend rules (D049). */
export class PayrollDemoBackend {
  private components: SalaryComponent[] = (
    [
      ['pc-basic', 'Basic salary', 'BASIC', 'earning', 'fixed', null, true, true],
      ['pc-hra', 'House rent allowance', 'HRA', 'earning', 'percent_of_basic', 4500, false, true],
      ['pc-med', 'Medical allowance', 'MED', 'earning', 'percent_of_basic', 1000, false, false],
      ['pc-conv', 'Conveyance allowance', 'CONV', 'earning', 'fixed', null, false, true],
      ['pc-pf', 'Provident fund', 'PF', 'deduction', 'percent_of_basic', 833, false, false],
      ['pc-eobi', 'EOBI', 'EOBI', 'deduction', 'fixed', null, false, false],
    ] as const
  ).map(([id, name, code, kind, calc, rate_bp, is_basic, is_taxable], i) => ({
    id,
    name,
    code,
    kind,
    calc,
    rate_bp,
    is_basic,
    is_taxable,
    is_active: true,
    sort: i + 1,
  }));

  private structures: Omit<SalaryStructure, 'employees'>[] = [
    {
      id: 'ps-standard',
      name: 'Standard',
      description: 'Basic with house rent, medical and conveyance; EOBI deducted.',
      is_active: true,
      lines: [
        { component_id: 'pc-basic', amount_minor: null, rate_bp: null },
        { component_id: 'pc-hra', amount_minor: null, rate_bp: null },
        { component_id: 'pc-med', amount_minor: null, rate_bp: null },
        { component_id: 'pc-conv', amount_minor: 300000, rate_bp: null },
        { component_id: 'pc-eobi', amount_minor: 37000, rate_bp: null },
      ],
    },
    {
      id: 'ps-senior',
      name: 'Senior staff',
      description: 'Standard plus provident fund.',
      is_active: true,
      lines: [
        { component_id: 'pc-basic', amount_minor: null, rate_bp: null },
        { component_id: 'pc-hra', amount_minor: null, rate_bp: 5000 },
        { component_id: 'pc-med', amount_minor: null, rate_bp: null },
        { component_id: 'pc-conv', amount_minor: 500000, rate_bp: null },
        { component_id: 'pc-pf', amount_minor: null, rate_bp: null },
        { component_id: 'pc-eobi', amount_minor: 37000, rate_bp: null },
      ],
    },
  ];

  private revisions: StoredRevision[] = [];
  private runs: PayrollRun[] = [];
  private slips = new Map<string, Payslip>();
  private accounts = new Map<string, PayAccount>();
  private loans: Omit<Loan, 'status' | 'recovered_minor' | 'outstanding_minor' | 'recoveries'>[] =
    [];
  private recoveries: { loan_id: string; slip_id: string; period: string; amount_minor: number }[] =
    [];
  private taxable = new Map<string, number>();
  /** Staff expense claims (P7, API D111); the first was paid with the salary two months back. */
  private claimFiles = new Map<string, ClaimFile>();
  private claimList: StoredClaim[] = [
    this.seedClaim('emp-5', 'supplies', 'Exam paper printing', -80, 650000, 'approved', 1),
  ];
  /** One-time items and recovery overrides per run (P1, API D105). */
  private adjustments: (AdjustmentRow & { run_id: string })[] = [];
  private overrides: { run_id: string; loan_id: string; amount_minor: number; note: string }[] = [];
  private slabs = new Map<number, TaxSlab[]>();
  private rules: AttendanceRules = { ...DEFAULT_ATTENDANCE_RULES };
  private schemeList: Scheme[] = [];
  private incrementList: Increment[] = [];
  private schemeMemberList: {
    scheme_id: string;
    employee_id: string;
    member_number: string | null;
  }[] = [];
  private readonly fyStart = 7;
  private slipOpts: PayslipOptions = { ...DEFAULT_PAYSLIP_OPTIONS };

  constructor() {
    // A salaried tax table for this tax year and the last one.
    const fy = fiscalYearOf(todayIso(), this.fyStart);
    const table: TaxSlab[] = [
      { from_minor: 0, to_minor: 60000000, fixed_minor: 0, rate_bp: 0 },
      { from_minor: 60000000, to_minor: 120000000, fixed_minor: 0, rate_bp: 500 },
      { from_minor: 120000000, to_minor: 220000000, fixed_minor: 3000000, rate_bp: 1500 },
      { from_minor: 220000000, to_minor: null, fixed_minor: 18000000, rate_bp: 2500 },
    ];
    this.slabs.set(fy, table);
    this.slabs.set(fy - 1, table);
    const month = todayIso().slice(0, 7);
    const loan = (
      emp: number,
      kind: 'loan' | 'advance',
      principal: number,
      inst: number,
      back: number,
      reason: string | null,
    ) =>
      this.loans.push({
        id: nid('loan'),
        employee_id: `emp-${emp}`,
        employee_name: STAFF[emp - 1][0],
        employee_code: `EMP-${String(emp).padStart(3, '0')}`,
        kind,
        principal_minor: principal,
        installment_minor: kind === 'advance' ? principal : inst,
        start_period: shiftMonth(month, -back),
        reason,
        created_at: `${shiftMonth(month, -back - 1)}-20T09:00:00Z`,
        cancelled_at: null,
      });
    loan(2, 'loan', 6000000, 1000000, 2, 'Motorbike');
    loan(3, 'advance', 1500000, 0, 1, 'Family emergency');
    loan(9, 'loan', 10000000, 2000000, 2, 'Home repairs');
    loan(4, 'loan', 3000000, 500000, 0, null);

    STAFF.forEach((_, i) => {
      const basic = BASICS[i];
      if (!basic) return;
      const empId = `emp-${i + 1}`;
      const senior = basic >= 8500000;
      const st = senior ? 'ps-senior' : 'ps-standard';
      // Everyone started in 2023; a 10 % increment from July 2025.
      this.add(
        empId,
        st,
        '2023-08-01',
        { 'pc-basic': Math.round(basic / 1.1 / 100) * 100 },
        'Joining salary',
      );
      this.add(empId, st, '2025-07-01', { 'pc-basic': basic }, 'Annual increment');
    });
    STAFF.forEach(([name], i) => {
      if (i >= 9) return;
      this.accounts.set(`emp-${i + 1}`, {
        pay_mode: 'bank',
        bank_name: i % 2 ? 'MCB Bank' : 'HBL',
        account_title: name,
        account_number: `PK${36 + i}HABB00000${String(1234567 + i * 7919).padStart(9, '0')}`,
      });
    });
    // The two months before this one were paid.
    const thisMonth = todayIso().slice(0, 7);
    for (const [back, status] of [
      [2, 'locked'],
      [1, 'paid'],
    ] as const) {
      const period = shiftMonth(thisMonth, -back);
      const run = this.createRun('b-main', period);
      run.status = status;
      run.approved_by_name = 'Sana Malik';
      run.paid_by_name = 'Omar Farooq';
      run.paid_on = `${shiftMonth(period, 1)}-01`;
      run.payment_ref = `HBL batch ${period.replace('-', '')}`;
      if (status === 'locked') run.locked_at = `${shiftMonth(period, 1)}-05T10:00:00Z`;
      for (const p of run.payslips) {
        const sl = this.slips.get(p.id)!;
        sl.run_status = status;
        sl.paid_on = run.paid_on;
        this.addPayment(sl, sl.net_minor, run.paid_on, sl.pay_mode, run.payment_ref, 'Omar Farooq');
      }
      this.totals(run);
    }
    // Claims after the paid months: some waiting, one approved for the next run, one for Accounts to pay.
    this.claimList.push(
      this.seedClaim('emp-3', 'travel', 'Taxi to the board office', -6, 250000, 'submitted', 1),
      this.seedClaim('emp-4', 'supplies', 'Science fair materials', -4, 480000, 'submitted', 2),
      this.seedClaim('emp-1', 'training', 'Phonics workshop fee', -12, 300000, 'approved', 1),
      this.seedClaim(
        'emp-6',
        'meals',
        'Sports day lunch for volunteers',
        -9,
        120000,
        'approved',
        1,
      ),
      this.seedClaim('emp-2', 'phone', 'Phone top-up', -15, 30000, 'rejected', 0),
      this.seedClaim('emp-9', 'travel', 'Parent meeting travel', -3, 150000, 'submitted', 1),
    );
    const lunch = this.claimList.find((c) => c.title.startsWith('Sports day'))!;
    lunch.approved_minor = 100000;
    lunch.pay_via = 'accounts';
    lunch.decision_note = 'Lunch is capped at Rs 1,000.';
  }

  private seedClaim(
    emp: string,
    category: Claim['category'],
    title: string,
    daysAgo: number,
    amount: number,
    status: StoredClaim['status'],
    receipts: number,
  ): StoredClaim {
    const i = Number(emp.replace('emp-', '')) - 1;
    const date = addDays(todayIso(), daysAgo);
    const ids = Array.from({ length: receipts }, (_, k) => {
      const f = {
        id: nid('rcpt'),
        file_name: k ? `receipt-${k + 1}.jpg` : 'receipt.pdf',
        mime: k ? 'image/jpeg' : 'application/pdf',
        size_bytes: 180000 + k * 52000,
      };
      this.claimFiles.set(f.id, f);
      return f.id;
    });
    const decided = status === 'approved' || status === 'rejected';
    return {
      id: nid('claim'),
      employee_id: emp,
      employee_name: STAFF[i][0],
      employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
      category,
      title,
      expense_date: date,
      amount_minor: amount,
      note: null,
      status,
      approved_minor: status === 'approved' ? amount : null,
      pay_via: status === 'approved' ? 'payroll' : null,
      decided_at: decided ? `${addDays(date, 2)}T10:00:00Z` : null,
      decision_note:
        status === 'rejected' ? 'Phone use is covered by the monthly allowance.' : null,
      payroll_run_id: null,
      slip_id: null,
      paid_on: null,
      paid_mode: null,
      payment_ref: null,
      receipt_ids: ids,
      created_at: `${addDays(date, 1)}T09:00:00Z`,
    };
  }

  private structure(id: string): SalaryStructure {
    const s = this.structures.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Salary structure not found.');
    return { ...s, employees: 0 };
  }

  private add(
    employeeId: string,
    structureId: string,
    from: string,
    amounts: Record<string, number>,
    reason: string | null,
  ): void {
    const s = this.structure(structureId);
    const b = computeSalary(this.components, s, amounts);
    if (!isBreakdown(b)) throw fail(422, b.error, b.error);
    const latest = this.latest(employeeId);
    if (latest) latest.effective_to = addDays(from, -1);
    this.revisions.push({
      ...b,
      id: nid('rev'),
      employee_id: employeeId,
      structure_id: s.id,
      structure_name: s.name,
      effective_from: from,
      effective_to: null,
      amounts,
      reason,
      created_by_name: 'Sana Malik',
      created_at: `${from}T09:00:00Z`,
    });
  }

  private latest(employeeId: string): StoredRevision | undefined {
    return this.revisions
      .filter((r) => r.employee_id === employeeId)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
  }

  private current(employeeId: string): StoredRevision | undefined {
    const today = todayIso();
    return this.revisions.find(
      (r) =>
        r.employee_id === employeeId &&
        r.effective_from <= today &&
        (!r.effective_to || r.effective_to >= today),
    );
  }

  listComponents(): SalaryComponent[] {
    return [...this.components].sort((a, b) => a.sort - b.sort);
  }

  saveComponent(id: string | null, input: SalaryComponentInput): SalaryComponent {
    const code = (input.code?.trim() || initials(input.name)).toUpperCase();
    if (this.components.some((c) => c.code === code && c.id !== id))
      throw fail(409, 'component_code_taken', 'Another component already uses this code.');
    const rate_bp = input.calc === 'percent_of_basic' ? (input.rate_bp ?? 0) : null;
    if (id) {
      const c = this.components.find((x) => x.id === id);
      if (!c) throw fail(404, 'not_found', 'Salary component not found.');
      if (c.is_basic && (input.kind !== 'earning' || input.calc !== 'fixed' || !input.is_active))
        throw fail(422, 'basic_fixed', 'Basic salary is always an active, fixed earning.');
      const used = this.structures.some((s) => s.lines.some((l) => l.component_id === id));
      if (used && (input.kind !== c.kind || input.calc !== c.calc))
        throw fail(409, 'component_in_use', 'Structures use this component.');
      Object.assign(c, { ...input, code, rate_bp });
      return { ...c };
    }
    const c: SalaryComponent = {
      id: nid('pc'),
      name: input.name,
      code,
      kind: input.kind,
      calc: input.calc,
      rate_bp,
      is_basic: false,
      is_taxable: input.is_taxable,
      is_active: input.is_active,
      sort: input.sort,
    };
    this.components.push(c);
    return { ...c };
  }

  listStructures(): SalaryStructure[] {
    return this.structures.map((s) => ({
      ...s,
      employees: STAFF.filter((_, i) => this.current(`emp-${i + 1}`)?.structure_id === s.id).length,
    }));
  }

  saveStructure(id: string | null, input: SalaryStructureInput): SalaryStructure {
    if (this.structures.some((s) => s.name === input.name && s.id !== id))
      throw fail(409, 'structure_name_taken', 'Another structure already has this name.');
    const basic = this.components.find((c) => c.is_basic)!;
    if (!input.lines.some((l) => l.component_id === basic.id))
      throw fail(422, 'no_basic', 'A structure must include the basic salary.');
    const lines = this.components
      .filter((c) => input.lines.some((l) => l.component_id === c.id))
      .map((c) => {
        const l = input.lines.find((x) => x.component_id === c.id)!;
        return {
          component_id: c.id,
          amount_minor: l.amount_minor ?? null,
          rate_bp: l.rate_bp ?? null,
        };
      });
    const body = {
      name: input.name,
      description: input.description || null,
      is_active: input.is_active,
      lines,
    };
    if (id) {
      const s = this.structures.find((x) => x.id === id);
      if (!s) throw fail(404, 'not_found', 'Salary structure not found.');
      Object.assign(s, body);
      return this.listStructures().find((x) => x.id === id)!;
    }
    const s = { id: nid('ps'), ...body };
    this.structures.push(s);
    return { ...s, employees: 0 };
  }

  register(f: RegisterFilter): SalaryRegister {
    const q = f.q?.trim().toLowerCase() ?? '';
    const out: SalaryRegister = {
      rows: [],
      totals: { employees: 0, missing: 0, gross_minor: 0, deductions_minor: 0, net_minor: 0 },
    };
    STAFF.forEach(([full_name, designation_name], i) => {
      const id = `emp-${i + 1}`;
      const code = `EMP-${String(i + 1).padStart(3, '0')}`;
      if (q && !full_name.toLowerCase().includes(q) && !code.toLowerCase().includes(q)) return;
      const r = this.current(id);
      if (f.missing && r) return;
      out.rows.push({
        employee_id: id,
        full_name,
        employee_code: code,
        branch_id: 'b-main',
        status: 'active',
        designation_name,
        has_salary: !!r,
        effective_from: r?.effective_from ?? null,
        structure_name: r?.structure_name ?? '',
        gross_minor: r?.gross_minor ?? 0,
        deductions_minor: r?.deductions_minor ?? 0,
        net_minor: r?.net_minor ?? 0,
      });
      const t = out.totals;
      t.employees++;
      if (!r) t.missing++;
      t.gross_minor += r?.gross_minor ?? 0;
      t.deductions_minor += r?.deductions_minor ?? 0;
      t.net_minor += r?.net_minor ?? 0;
    });
    return out;
  }

  salary(employeeId: string): EmployeeSalary {
    const i = Number(employeeId.replace('emp-', '')) - 1;
    if (!STAFF[i]) throw fail(404, 'not_found', 'Employee not found.');
    const cur = this.current(employeeId);
    const history = this.revisions
      .filter((r) => r.employee_id === employeeId)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))
      .map(({ employee_id: _, ...r }) => ({ ...r, is_current: r.id === cur?.id }));
    return {
      employee_id: employeeId,
      employee_name: STAFF[i][0],
      employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
      current: history.find((r) => r.is_current) ?? null,
      history,
    };
  }

  revise(employeeId: string, input: SalaryRevisionInput): EmployeeSalary {
    this.salary(employeeId);
    if (input.effective_from < '2023-08-01')
      throw fail(422, 'validation_failed', 'A salary can’t start before the joining date.');
    const latest = this.latest(employeeId);
    if (latest && input.effective_from <= latest.effective_from)
      throw fail(409, 'revision_order', 'Revisions are added in date order.');
    if (!this.structure(input.structure_id).is_active)
      throw fail(422, 'structure_inactive', 'That structure isn’t in use.');
    this.add(
      employeeId,
      input.structure_id,
      input.effective_from,
      input.amounts,
      input.reason || null,
    );
    return this.salary(employeeId);
  }

  deleteRevision(employeeId: string, revisionId: string): EmployeeSalary {
    const latest = this.latest(employeeId);
    if (!latest || latest.id !== revisionId) {
      if (this.revisions.some((r) => r.id === revisionId))
        throw fail(409, 'not_latest_revision', 'Only the latest revision can be deleted.');
      throw fail(404, 'not_found', 'Salary revision not found.');
    }
    this.revisions = this.revisions.filter((r) => r.id !== revisionId);
    const prev = this.latest(employeeId);
    if (prev) prev.effective_to = null;
    return this.salary(employeeId);
  }

  // ── Payroll runs ──

  private revisionOn(employeeId: string, date: string): StoredRevision | undefined {
    return this.revisions.find(
      (r) =>
        r.employee_id === employeeId &&
        r.effective_from <= date &&
        (!r.effective_to || r.effective_to >= date),
    );
  }

  private compute(run: PayrollRun): void {
    const gone = new Set(run.payslips.map((p) => p.id));
    for (const id of gone) this.slips.delete(id);
    this.recoveries = this.recoveries.filter((r) => !gone.has(r.slip_id));
    this.releaseClaims(run.id);
    const end = `${shiftMonth(run.period, 1)}-01`;
    const last = addDays(end, -1);
    const dim = Number(last.slice(8));
    run.payslips = [];
    run.skipped = [];
    if (run.branch_id !== 'b-main') return this.totals(run);
    STAFF.forEach(([name, designation], i) => {
      const id = `emp-${i + 1}`;
      const code = `EMP-${String(i + 1).padStart(3, '0')}`;
      const rev = this.revisionOn(id, last);
      if (!rev) {
        run.skipped.push({
          employee_id: id,
          employee_name: name,
          employee_code: code,
          reason: 'no_salary',
        });
        return;
      }
      const gross = rev.gross_minor;
      const lines: SalaryLine[] = rev.lines.map((l) => ({ ...l }));
      // The demo month: Bilal was absent a day, Usman took two days of unpaid leave.
      const unpaid = id === 'emp-6' ? 2 : 0;
      const absent = id === 'emp-2' ? 1 : 0;
      if (unpaid)
        lines.push(
          this.synthetic('UNPAID', `Unpaid leave (${unpaid} days)`, dayPay(gross, unpaid, dim)),
        );
      if (absent)
        lines.push(this.synthetic('ABSENT', 'Absence (1 day)', dayPay(gross, absent, dim)));
      // Late marks and early leaving dock half days by the school's rules (P2, D106).
      const att = DEMO_MARKS[id];
      const r = this.rules;
      if (att) {
        const halfPay = (h: number) => Math.floor((gross * h + dim) / (2 * dim));
        const word = (h: number) => (h === 1 ? 'half a day' : h === 2 ? '1 day' : `${h / 2} days`);
        const lh = dockedHalves(att.late, r.late_count, r.late_halves);
        if (lh)
          lines.push(
            this.synthetic('LATE', `Late arrivals (${att.late} → ${word(lh)})`, halfPay(lh)),
          );
        const eh = dockedHalves(att.early, r.early_count, r.early_halves);
        if (eh)
          lines.push(
            this.synthetic('EARLY', `Early leaving (${att.early} → ${word(eh)})`, halfPay(eh)),
          );
      }
      // Tax on annualised taxable pay, then loan recoveries, each capped at what's left (D051).
      const taxableEarn = lines
        .filter((l) => l.kind !== 'deduction' && l.is_taxable)
        .reduce((a, l) => a + l.amount_minor, 0);
      const docked = lines
        .filter((l) => ['UNPAID', 'ABSENT', 'LATE', 'EARLY'].includes(l.code))
        .reduce((a, l) => a + l.amount_minor, 0);
      // One-time earnings join before tax; taxable ones are taxed in full (D105).
      const oneTime = this.adjustments.filter((a) => a.run_id === run.id && a.employee_id === id);
      let extra = 0;
      let extraTaxable = 0;
      for (const a of oneTime.filter((x) => x.kind === 'earning')) {
        lines.push({
          component_id: '00000000-0000-0000-0000-000000000000',
          code: `OT_E_${a.category.toUpperCase()}`,
          name: a.label,
          kind: 'earning',
          is_taxable: a.is_taxable,
          amount_minor: a.amount_minor,
          ref_id: a.id,
        });
        extra += a.amount_minor;
        if (a.is_taxable) extraTaxable += a.amount_minor;
      }
      if (att?.overtime && r.overtime_basis !== 'off') {
        const basis =
          r.overtime_basis === 'gross'
            ? gross
            : (rev.lines.find((l) => l.component_id === r.overtime_component_id)?.amount_minor ??
              0);
        const ot = overtimePay(r, basis, dim, att.overtime);
        if (ot) {
          lines.push({
            component_id: '00000000-0000-0000-0000-000000000000',
            code: 'OVERTIME',
            name: `Overtime (${hoursLabel(att.overtime)})`,
            kind: 'earning',
            is_taxable: r.overtime_taxable,
            amount_minor: ot,
          });
          extra += ot;
          if (r.overtime_taxable) extraTaxable += ot;
        }
      }
      // Arrears for earlier approved months on an older salary (D108): owed → an earning taxed in full.
      const months = this.slipArrears(run, id);
      const arTotal = months.reduce((a, m) => a + m.amount_minor, 0);
      const arTax = months.reduce((a, m) => a + m.taxable_minor, 0);
      const arLabel = (prefix: string) =>
        arrearsLabel(prefix, months[0].period, months[months.length - 1].period);
      if (arTotal > 0) {
        lines.push({
          component_id: NIL_COMPONENT,
          code: 'ARREARS',
          name: arLabel('Arrears'),
          kind: 'earning',
          is_taxable: arTax > 0,
          amount_minor: arTotal,
        });
        extra += arTotal;
        extraTaxable += Math.max(0, arTax);
      }
      // Scheme shares on earned pay (D107); deductible employee shares lower taxable pay.
      const contribs = this.slipSchemes(id, lines);
      const deductible = contribs
        .filter((c) => this.schemeList.find((x) => x.id === c.scheme_id)?.employee_tax_deductible)
        .reduce((a, c) => a + c.employee_minor, 0);
      const taxable0 =
        (gross && taxableEarn
          ? Math.max(0, taxableEarn - Math.floor((docked * taxableEarn + gross / 2) / gross))
          : 0) + extraTaxable;
      const taxable = Math.max(0, taxable0 - deductible);
      const slipId = nid('slip');
      let left =
        gross +
        extra -
        lines.filter((l) => l.kind === 'deduction').reduce((a, l) => a + l.amount_minor, 0);
      const take = (code: string, name: string, want: number) => {
        const amt = Math.min(want, left);
        if (amt <= 0) return 0;
        lines.push(this.synthetic(code, name, amt));
        left -= amt;
        return amt;
      };
      const slabs = this.slabs.get(fiscalYearOf(`${run.period}-01`, this.fyStart)) ?? [];
      if (slabs.length) take('TAX', 'Income tax', monthlyTax(slabs, taxable));
      for (const c of contribs) c.employee_minor = take(`SC_${c.code}`, c.name, c.employee_minor);
      let settle: ArrearMonth[] = months;
      if (arTotal < 0) {
        // Overpaid earlier: recovered as far as pay allows, oldest month first.
        let budget =
          take('ARREARS_REC', arLabel('Overpaid earlier'), -arTotal) +
          months.filter((m) => m.amount_minor > 0).reduce((a, m) => a + m.amount_minor, 0);
        settle = months.filter((m) => m.amount_minor > 0);
        for (const m of months.filter((x) => x.amount_minor < 0)) {
          const got = Math.min(-m.amount_minor, budget);
          if (got <= 0) break;
          settle.push({
            period: m.period,
            amount_minor: -got,
            taxable_minor: -Math.round((-m.taxable_minor * got) / -m.amount_minor),
          });
          budget -= got;
        }
      }
      for (const a of oneTime.filter((x) => x.kind === 'deduction')) {
        const amt = take(`OT_D_${a.category.toUpperCase()}`, a.label, a.amount_minor);
        if (amt) lines[lines.length - 1].ref_id = a.id;
      }
      for (const l of this.loans) {
        const st = this.loanOut(l);
        if (l.employee_id !== id || st.status !== 'active' || l.start_period > run.period) continue;
        const amt = take(
          l.kind === 'advance' ? 'ADVANCE' : 'LOAN',
          l.kind === 'advance' ? 'Salary advance recovery' : 'Loan recovery',
          Math.min(
            this.overrides.find((o) => o.run_id === run.id && o.loan_id === l.id)?.amount_minor ??
              l.installment_minor,
            st.outstanding_minor,
          ),
        );
        if (amt)
          this.recoveries.push({
            loan_id: l.id,
            slip_id: slipId,
            period: run.period,
            amount_minor: amt,
          });
      }
      // Approved expense claims come last, outside tax, so nothing taken from pay eats into them (D111).
      let claimed = 0;
      for (const c of this.claimList) {
        if (c.employee_id !== id || c.status !== 'approved' || c.pay_via !== 'payroll') continue;
        if (c.payroll_run_id) continue;
        const amt = c.approved_minor ?? c.amount_minor;
        lines.push({
          component_id: NIL_COMPONENT,
          code: 'CLAIM',
          name: `Reimbursement · ${c.title}`,
          kind: 'earning',
          is_taxable: false,
          amount_minor: amt,
        });
        claimed += amt;
        c.payroll_run_id = run.id;
        c.slip_id = slipId;
      }
      extra += claimed;
      this.taxable.set(slipId, taxable);
      const deductions = lines
        .filter((l) => l.kind === 'deduction')
        .reduce((a, l) => a + l.amount_minor, 0);
      const acct = this.account(id);
      const slip: Payslip = {
        id: slipId,
        employee_id: id,
        employee_name: name,
        employee_code: code,
        designation_name: designation,
        payable_days: dim - unpaid - absent,
        unpaid_leave_days: unpaid,
        absent_days: absent,
        gross_minor: gross + extra,
        deductions_minor: deductions,
        net_minor: gross + extra - deductions,
        pay_mode: acct.pay_mode,
        payroll_run_id: run.id,
        period: run.period,
        run_status: run.status,
        branch_name: run.branch_name,
        days_in_month: dim,
        lines,
        bank_name: acct.pay_mode === 'bank' ? acct.bank_name : null,
        account_title: acct.account_title,
        account_number: acct.pay_mode === 'bank' ? acct.account_number : null,
        paid_on: null,
        contributions: contribs.filter((c) => c.employee_minor || c.employer_minor),
        employer_minor: contribs.reduce((a, c) => a + c.employer_minor, 0),
        arrears: settle.filter((m) => m.amount_minor),
        held: false,
        hold_reason: null,
        paid_minor: 0,
        outstanding_minor: gross + extra - deductions,
        payments: [],
      };
      this.slips.set(slip.id, slip);
      const {
        payroll_run_id: _r,
        period: _p,
        run_status: _s,
        branch_name: _b,
        days_in_month: _d,
        lines: _l,
        bank_name: _bn,
        account_title: _at,
        account_number: _an,
        paid_on: _po,
        contributions: _c,
        employer_minor: _e,
        arrears: _ar,
        payments: _pm,
        ...row
      } = slip;
      run.payslips.push(row);
    });
    run.computed_at = new Date().toISOString();
    run.computed_by_name = 'Omar Farooq';
    this.totals(run);
  }

  private synthetic(code: string, name: string, amount: number): SalaryLine {
    return {
      component_id: '00000000-0000-0000-0000-000000000000',
      code,
      name,
      kind: 'deduction',
      is_taxable: false,
      amount_minor: amount,
    };
  }

  private totals(run: PayrollRun): void {
    run.employees = run.payslips.length;
    run.skipped_count = run.skipped.length;
    run.gross_minor = run.payslips.reduce((a, p) => a + p.gross_minor, 0);
    run.deductions_minor = run.payslips.reduce((a, p) => a + p.deductions_minor, 0);
    run.net_minor = run.payslips.reduce((a, p) => a + p.net_minor, 0);
    run.employer_minor = run.payslips.reduce(
      (a, p) => a + (this.slips.get(p.id)?.employer_minor ?? 0),
      0,
    );
    // D109: copy each slip's hold and payment state onto its row.
    for (const row of run.payslips) {
      const sl = this.slips.get(row.id);
      if (!sl) continue;
      row.pay_mode = sl.pay_mode;
      row.held = sl.held ?? false;
      row.hold_reason = sl.hold_reason ?? null;
      row.paid_minor = sl.paid_minor ?? 0;
      row.outstanding_minor = row.net_minor - row.paid_minor;
      sl.outstanding_minor = row.outstanding_minor;
      row.emailed_at = sl.emailed_at ?? null;
    }
    run.emailed_count = run.payslips.filter((p) => p.emailed_at).length;
    run.held_count = run.payslips.filter((p) => p.held).length;
    run.paid_minor = run.payslips.reduce((a, p) => a + (p.paid_minor ?? 0), 0);
    run.outstanding_minor = run.net_minor - run.paid_minor;
  }

  // ── Payslips out (P6, API D110) ──

  payslipOptions(): PayslipOptions {
    return { ...this.slipOpts };
  }

  setPayslipOptions(o: PayslipOptions): PayslipOptions {
    this.slipOpts = { ...o };
    return { ...this.slipOpts };
  }

  emailPayslips(runId: string, ids?: string[]): EmailResult {
    const run = this.findRun(runId);
    if (run.status !== 'paid' && run.status !== 'locked')
      throw fail(409, 'email_not_ready', 'Payslips can be emailed once the run is paid or locked.');
    if (ids?.some((id) => !run.payslips.some((p) => p.id === id)))
      throw fail(404, 'not_found', 'Payslip not found.');
    return this.sendEmails(run, ids);
  }

  private sendEmails(run: PayrollRun, ids?: string[]): EmailResult {
    const out: EmailResult = { sent: 0, held: 0, no_email: [] };
    const now = new Date().toISOString();
    for (const row of run.payslips) {
      if (ids && !ids.includes(row.id)) continue;
      const sl = this.slips.get(row.id)!;
      if (sl.held) {
        out.held++;
      } else if (NO_EMAIL.has(sl.employee_id)) {
        out.no_email.push({
          payslip_id: sl.id,
          employee_name: sl.employee_name,
          employee_code: sl.employee_code,
        });
      } else {
        sl.emailed_at = now;
        sl.email_count = (sl.email_count ?? 0) + 1;
        out.sent++;
      }
    }
    this.totals(run);
    return out;
  }

  /** A copy of the payslip with what the school chose to show. */
  private withExtras(sl: Payslip): Payslip {
    const o = this.slipOpts;
    const out: Payslip = {
      ...sl,
      email_count: sl.email_count ?? 0,
      ytd: null,
      leave: null,
      attendance: null,
    };
    if (o.show_ytd) {
      const fy = fiscalYearOf(`${sl.period}-01`, this.fyStart);
      const from = `${fy}-${String(this.fyStart).padStart(2, '0')}`;
      const months = [...this.slips.values()].filter(
        (x) =>
          x.employee_id === sl.employee_id &&
          x.period >= from &&
          x.period <= sl.period &&
          (x.id === sl.id ||
            (x.period < sl.period && ['approved', 'paid', 'locked'].includes(x.run_status))),
      );
      const sum = (f: (x: Payslip) => number) => months.reduce((a, x) => a + f(x), 0);
      out.ytd = {
        fiscal_year: `${fy}–${String((fy + 1) % 100).padStart(2, '0')}`,
        from_period: from,
        months: months.length,
        gross_minor: sum((x) => x.gross_minor),
        tax_minor: sum((x) =>
          x.lines
            .filter((l) => l.kind === 'deduction' && l.code === 'TAX')
            .reduce((a, l) => a + l.amount_minor, 0),
        ),
        deductions_minor: sum((x) => x.deductions_minor),
        net_minor: sum((x) => x.net_minor),
        employer_minor: sum((x) => x.employer_minor ?? 0),
      };
    }
    if (o.show_leave) {
      const used = DEMO_LEAVE_USED[sl.employee_id] ?? {};
      out.leave = DEMO_LEAVE.map((t) => ({
        name: t.name,
        code: t.code,
        is_paid: true,
        allowed: t.allowed,
        used: used[t.code] ?? 0,
        remaining: Math.max(t.allowed - (used[t.code] ?? 0), 0),
      }));
    }
    if (o.show_attendance) {
      const [y, m] = sl.period.split('-').map(Number);
      let working = 0;
      for (let d = 1; d <= sl.days_in_month; d++) {
        const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        if (wd !== 0) working++; // the demo school works Monday to Saturday
      }
      const marks = DEMO_MARKS[sl.employee_id];
      const late = marks?.late ?? 0;
      const absent = Math.floor(sl.absent_days);
      const onLeave = Math.floor(sl.unpaid_leave_days);
      out.attendance = {
        marked: working,
        present: working - late - absent - onLeave,
        late,
        half_day: 0,
        absent,
        on_leave: onLeave,
        left_early: marks?.early ?? 0,
        overtime_minutes: marks?.overtime ?? 0,
      };
    }
    return out;
  }

  // ── Holds and part-payments (P5, API D109) ──

  private addPayment(
    sl: Payslip,
    amount: number,
    paidOn: string,
    mode: PayMode,
    reference: string | null | undefined,
    by = 'Sana Malik',
  ): void {
    if (amount <= 0) return;
    sl.payments = [
      ...(sl.payments ?? []),
      {
        id: nid('pp'),
        amount_minor: amount,
        paid_on: paidOn,
        mode,
        reference: reference || null,
        created_by_name: by,
        created_at: new Date().toISOString(),
      },
    ];
    sl.paid_minor = (sl.paid_minor ?? 0) + amount;
    sl.outstanding_minor = sl.net_minor - sl.paid_minor;
  }

  private runSlip(runId: string, id: string): { run: PayrollRun; sl: Payslip } {
    const run = this.findRun(runId);
    const sl = this.slips.get(id);
    if (!sl || sl.payroll_run_id !== runId) throw fail(404, 'not_found', 'Payslip not found.');
    return { run, sl };
  }

  holdPayslip(runId: string, id: string, hold: boolean, reason?: string): Payslip {
    const { run, sl } = this.runSlip(runId, id);
    if (!['computed', 'approved', 'paid'].includes(run.status))
      throw fail(409, 'invalid_status', `A payslip on a ${run.status} run can’t be held.`);
    if (hold && (sl.paid_minor ?? 0) >= sl.net_minor && sl.net_minor > 0)
      throw fail(409, 'payslip_paid', 'This payslip is already fully paid.');
    sl.held = hold;
    sl.hold_reason = hold ? reason?.trim() || null : null;
    this.totals(run);
    return this.withExtras(sl);
  }

  setPayMode(runId: string, id: string, mode: PayMode): Payslip {
    const { run, sl } = this.runSlip(runId, id);
    if (run.status === 'locked') throw fail(409, 'invalid_status', 'This run is locked.');
    const acct = this.account(sl.employee_id);
    if (mode === 'bank' && !acct.account_number)
      throw fail(422, 'no_bank_account', 'Add a bank account for this employee first.');
    sl.pay_mode = mode;
    sl.bank_name = mode === 'bank' ? acct.bank_name : null;
    sl.account_number = mode === 'bank' ? acct.account_number : null;
    this.totals(run);
    return this.withExtras(sl);
  }

  paySlip(runId: string, id: string, input: SlipPaymentInput): Payslip {
    const { run, sl } = this.runSlip(runId, id);
    if (run.status !== 'approved' && run.status !== 'paid')
      throw fail(409, 'invalid_status', 'Approve the run before paying.');
    if (sl.held) throw fail(409, 'payslip_held', 'Release the payslip before paying it.');
    const owed = sl.net_minor - (sl.paid_minor ?? 0);
    if (owed <= 0) throw fail(409, 'payslip_paid', 'This payslip is already fully paid.');
    const amount = input.amount_minor ?? owed;
    if (amount > owed)
      throw fail(422, 'validation_failed', 'The amount is more than what is owed.', 'amount_minor');
    this.addPayment(sl, amount, input.paid_on, input.mode ?? sl.pay_mode, input.reference);
    sl.paid_on = input.paid_on;
    this.totals(run);
    return this.withExtras(sl);
  }

  // ── Arrears and increments (P4, API D108) ──

  /** Earlier approved months (up to 12 back) whose salary has since changed, as the API works them out. */
  private slipArrears(run: PayrollRun, employeeId: string): ArrearMonth[] {
    const from = shiftMonth(run.period, -12);
    const paid = new Map<string, SalaryLine[]>();
    for (const sl of this.slips.values()) {
      if (sl.employee_id !== employeeId || sl.period < from || sl.period >= run.period) continue;
      if (!['approved', 'paid', 'locked'].includes(sl.run_status)) continue;
      paid.set(sl.period, [...(paid.get(sl.period) ?? []), ...sl.lines]);
    }
    const out: ArrearMonth[] = [];
    for (const [period, lines] of [...paid].sort(([a], [b]) => a.localeCompare(b))) {
      const rev = this.revisionOn(employeeId, addDays(`${shiftMonth(period, 1)}-01`, -1));
      const due = rev ? regularEarnings(rev.lines) : { earn: 0, taxable: 0 };
      let settled = 0;
      let settledTax = 0;
      for (const sl of this.slips.values()) {
        if (sl.employee_id !== employeeId || sl.payroll_run_id === run.id) continue;
        for (const a of sl.arrears ?? []) {
          if (a.period !== period) continue;
          settled += a.amount_minor;
          settledTax += a.taxable_minor;
        }
      }
      const r = arrearFor(lines, due.earn, due.taxable, settled, settledTax);
      if (r.amount) out.push({ period, amount_minor: r.amount, taxable_minor: r.taxable });
    }
    return out;
  }

  private static readonly DEPTS = [
    { id: 'dep-acad', name: 'Academics' },
    { id: 'dep-sci', name: 'Science' },
    { id: 'dep-admin', name: 'Administration' },
  ];

  private deptOf(designation: string): string {
    if (['Teacher', 'Senior Teacher', 'Coordinator'].includes(designation)) return 'dep-acad';
    return designation === 'Lab Assistant' ? 'dep-sci' : 'dep-admin';
  }

  private desId(name: string): string {
    return `des-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  }

  departments(): { id: string; name: string }[] {
    return PayrollDemoBackend.DEPTS;
  }

  designations(): { id: string; name: string }[] {
    return [...new Set(STAFF.map(([, d]) => d))]
      .sort()
      .map((name) => ({ id: this.desId(name), name }));
  }

  private incrementRows(input: IncrementInput) {
    const p = incrementProblem(input);
    if (p) throw fail(422, 'validation_failed', p.message, p.field);
    const rows: (IncrementRow & { amounts?: Record<string, number>; structure_id?: string })[] = [];
    STAFF.forEach(([full_name, designation_name], i) => {
      const id = `emp-${i + 1}`;
      const latest = this.latest(id);
      if (
        input.department_ids?.length &&
        !input.department_ids.includes(this.deptOf(designation_name))
      )
        return;
      if (
        input.designation_ids?.length &&
        !input.designation_ids.includes(this.desId(designation_name))
      )
        return;
      if (input.structure_ids?.length && !input.structure_ids.includes(latest?.structure_id ?? ''))
        return;
      if (input.employee_ids?.length && !input.employee_ids.includes(id)) return;
      const row: IncrementRow & { amounts?: Record<string, number>; structure_id?: string } = {
        employee_id: id,
        full_name,
        employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
        branch_name: 'Main Campus',
        department_name:
          PayrollDemoBackend.DEPTS.find((d) => d.id === this.deptOf(designation_name))?.name ?? '',
        designation_name,
        structure_name: latest?.structure_name ?? '',
        current_from: latest?.effective_from ?? null,
        gross_before_minor: latest?.gross_minor ?? 0,
        gross_after_minor: latest?.gross_minor ?? 0,
        skip: null,
      };
      if (!latest) row.skip = 'no_salary';
      else if (input.effective_from <= latest.effective_from) row.skip = 'not_after_latest';
      else if (input.effective_from < '2023-08-01') row.skip = 'before_joining';
      else {
        const st = this.structure(latest.structure_id);
        const amounts = { ...latest.amounts };
        for (const l of latest.lines) {
          const c = this.components.find((x) => x.id === l.component_id);
          if (!c || c.kind === 'deduction' || c.calc === 'percent_of_basic') continue;
          if (c.is_basic || (input.target === 'earnings' && input.mode === 'percent'))
            amounts[c.id] = raiseAmount(input, l.amount_minor);
        }
        const b = computeSalary(this.components, st, amounts);
        if (!st.is_active) row.skip = 'structure_inactive';
        else if (!isBreakdown(b)) row.skip = b.error;
        else if (b.gross_minor === latest.gross_minor) row.skip = 'no_change';
        else {
          row.gross_after_minor = b.gross_minor;
          row.amounts = amounts;
          row.structure_id = st.id;
        }
      }
      rows.push(row);
    });
    return rows;
  }

  previewIncrement(input: IncrementInput): IncrementPreview {
    const rows = this.incrementRows(input);
    const ok = rows.filter((r) => !r.skip);
    const eff = input.effective_from.slice(0, 7);
    const latestPaid = [...this.slips.values()]
      .filter(
        (sl) =>
          ok.some((r) => r.employee_id === sl.employee_id) &&
          ['approved', 'paid', 'locked'].includes(sl.run_status),
      )
      .reduce((a, sl) => (sl.period > a ? sl.period : a), '');
    let arrears = 0;
    if (latestPaid >= eff) {
      const [y1, m1] = eff.split('-').map(Number);
      const [y2, m2] = latestPaid.split('-').map(Number);
      arrears = (y2 - y1) * 12 + (m2 - m1) + 1;
    }
    return {
      rows: rows.map(({ amounts: _a, structure_id: _s, ...r }) => r),
      employees: ok.length,
      skipped: rows.length - ok.length,
      gross_before_minor: ok.reduce((a, r) => a + r.gross_before_minor, 0),
      gross_after_minor: ok.reduce((a, r) => a + r.gross_after_minor, 0),
      arrears_months: arrears,
    };
  }

  applyIncrement(input: IncrementInput): Increment {
    const rows = this.incrementRows(input).filter((r) => !r.skip);
    if (!rows.length)
      throw fail(422, 'nothing_to_apply', 'No one in this selection can take the increment.');
    const [y, m, d] = input.effective_from.split('-');
    const label =
      input.label.trim() ||
      `Increment from ${Number(d)} ${periodLabel(`${y}-${m}`).split(' ')[0]} ${y}`;
    for (const r of rows)
      this.add(r.employee_id, r.structure_id!, input.effective_from, r.amounts!, label);
    const inc: Increment = {
      id: nid('inc'),
      label,
      effective_from: input.effective_from,
      mode: input.mode,
      target: input.target,
      rate_bp: input.rate_bp,
      amount_minor: input.amount_minor,
      round_to_minor: input.round_to_minor,
      filters: {},
      employees: rows.length,
      live: rows.length,
      gross_before_minor: rows.reduce((a, r) => a + r.gross_before_minor, 0),
      gross_after_minor: rows.reduce((a, r) => a + r.gross_after_minor, 0),
      created_by_name: 'Sana Malik',
      created_at: new Date().toISOString(),
    };
    this.incrementList.unshift(inc);
    return inc;
  }

  increments(): Increment[] {
    return this.incrementList.map((i) => ({
      ...i,
      live: this.revisions.filter(
        (r) => r.reason === i.label && r.effective_from === i.effective_from,
      ).length,
    }));
  }

  // ── Schemes (P3, API D107) ──

  /** Earned basic and regular gross on a slip's lines, then every scheme the employee belongs to. */
  private slipSchemes(employeeId: string, lines: SalaryLine[]): Contribution[] {
    const basicIds = new Set(this.components.filter((c) => c.is_basic).map((c) => c.id));
    let basic = 0;
    let gross = 0;
    let docked = 0;
    for (const l of lines) {
      if (
        l.kind !== 'deduction' &&
        !l.code.startsWith('OT_') &&
        l.code !== 'OVERTIME' &&
        l.code !== 'ARREARS'
      ) {
        gross += l.amount_minor;
        if (basicIds.has(l.component_id)) basic += l.amount_minor;
      } else if (['UNPAID', 'ABSENT', 'LATE', 'EARLY'].includes(l.code)) docked += l.amount_minor;
    }
    if (gross) basic -= Math.floor((docked * basic + Math.floor(gross / 2)) / gross);
    gross = Math.max(0, gross - docked);
    const out: Contribution[] = [];
    for (const sc of this.schemeList) {
      if (!sc.is_active) continue;
      if (
        sc.membership === 'enrolled' &&
        !this.schemeMemberList.some((m) => m.scheme_id === sc.id && m.employee_id === employeeId)
      )
        continue;
      const c = contribute(sc, sc.base === 'gross' ? gross : Math.max(0, basic));
      if (c.employee || c.employer)
        out.push({
          scheme_id: sc.id,
          code: sc.code,
          name: sc.name,
          category: sc.category,
          base_minor: c.base,
          employee_minor: c.employee,
          employer_minor: c.employer,
        });
    }
    return out;
  }

  private schemeView(sc: Scheme): Scheme {
    return {
      ...sc,
      member_count: this.schemeMemberList.filter((m) => m.scheme_id === sc.id).length,
      used: [...this.slips.values()].some((sl) =>
        (sl.contributions ?? []).some((c) => c.scheme_id === sc.id),
      ),
    };
  }

  schemes(): Scheme[] {
    return this.schemeList
      .map((sc) => this.schemeView(sc))
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name));
  }

  saveScheme(id: string | null, input: SchemeInput): Scheme {
    const bad = schemeProblem(input);
    if (bad) throw fail(422, 'validation_failed', bad.message, bad.field);
    const code = input.code.trim().toUpperCase();
    if (this.schemeList.some((x) => x.code === code && x.id !== id))
      throw fail(422, 'validation_failed', 'Another scheme uses this code.', 'code');
    const clean: SchemeInput = {
      ...input,
      name: input.name.trim(),
      code,
      employee_rate_bp: input.employee_calc === 'percent' ? input.employee_rate_bp : null,
      employee_fixed_minor: input.employee_calc === 'fixed' ? input.employee_fixed_minor : null,
      employer_rate_bp: input.employer_calc === 'percent' ? input.employer_rate_bp : null,
      employer_fixed_minor: input.employer_calc === 'fixed' ? input.employer_fixed_minor : null,
      employee_cap_minor: input.employee_calc === 'none' ? null : input.employee_cap_minor,
      employer_cap_minor: input.employer_calc === 'none' ? null : input.employer_cap_minor,
      employee_tax_deductible: input.employee_calc !== 'none' && input.employee_tax_deductible,
    };
    if (id) {
      const i = this.schemeList.findIndex((x) => x.id === id);
      if (i < 0) throw fail(404, 'not_found', 'Scheme not found.');
      this.schemeList[i] = { ...this.schemeList[i], ...clean };
      return this.schemeView(this.schemeList[i]);
    }
    if (this.schemeList.length >= 50)
      throw fail(422, 'too_many_schemes', 'A school can have at most 50 schemes.');
    const sc: Scheme = { ...clean, id: nid('scheme'), member_count: 0, used: false };
    this.schemeList.push(sc);
    return this.schemeView(sc);
  }

  deleteScheme(id: string): null {
    const sc = this.schemeList.find((x) => x.id === id);
    if (!sc) throw fail(404, 'not_found', 'Scheme not found.');
    if (this.schemeView(sc).used)
      throw fail(409, 'scheme_used', 'This scheme is on payslips; switch it off instead.');
    this.schemeList = this.schemeList.filter((x) => x.id !== id);
    this.schemeMemberList = this.schemeMemberList.filter((m) => m.scheme_id !== id);
    return null;
  }

  schemeMembers(id: string): SchemeMember[] {
    if (!this.schemeList.some((x) => x.id === id))
      throw fail(404, 'not_found', 'Scheme not found.');
    return this.schemeMemberList
      .filter((m) => m.scheme_id === id)
      .map((m) => {
        const i = Number(m.employee_id.replace('emp-', '')) - 1;
        return {
          employee_id: m.employee_id,
          employee_name: STAFF[i]?.[0] ?? '',
          employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
          branch_name: 'Main Campus',
          member_number: m.member_number,
        };
      })
      .sort((a, b) => a.employee_name.localeCompare(b.employee_name));
  }

  setSchemeMembers(
    id: string,
    members: { employee_id: string; member_number: string }[],
  ): SchemeMember[] {
    if (!this.schemeList.some((x) => x.id === id))
      throw fail(404, 'not_found', 'Scheme not found.');
    const seen = new Set<string>();
    members.forEach((m, i) => {
      if (seen.has(m.employee_id))
        throw fail(422, 'validation_failed', 'Listed more than once.', `members.${i}.employee_id`);
      seen.add(m.employee_id);
    });
    this.schemeMemberList = [
      ...this.schemeMemberList.filter((m) => m.scheme_id !== id),
      ...members.map((m) => ({
        scheme_id: id,
        employee_id: m.employee_id,
        member_number: m.member_number.trim() || null,
      })),
    ];
    return this.schemeMembers(id);
  }

  contributions(id: string, from: string, to: string): ContributionReport {
    const sc = this.schemeList.find((x) => x.id === id);
    if (!sc) throw fail(404, 'not_found', 'Scheme not found.');
    if (to < from)
      throw fail(422, 'validation_failed', "The end month can't be before the start.", 'to');
    const rows: ContributionReport['rows'] = [];
    for (const sl of [...this.slips.values()]) {
      if (!['approved', 'paid', 'locked'].includes(sl.run_status)) continue;
      if (sl.period < from || sl.period > to) continue;
      const c = (sl.contributions ?? []).find((x) => x.scheme_id === id);
      if (!c) continue;
      rows.push({
        period: sl.period,
        branch_name: sl.branch_name,
        employee_id: sl.employee_id,
        employee_name: sl.employee_name,
        employee_code: sl.employee_code,
        member_number:
          this.schemeMemberList.find((m) => m.scheme_id === id && m.employee_id === sl.employee_id)
            ?.member_number ?? null,
        base_minor: c.base_minor,
        employee_minor: c.employee_minor,
        employer_minor: c.employer_minor,
      });
    }
    rows.sort(
      (a, b) => a.period.localeCompare(b.period) || a.employee_name.localeCompare(b.employee_name),
    );
    return {
      scheme: this.schemeView(sc),
      from,
      to,
      rows,
      employees: new Set(rows.map((r) => r.employee_id)).size,
      employee_minor: rows.reduce((a, r) => a + r.employee_minor, 0),
      employer_minor: rows.reduce((a, r) => a + r.employer_minor, 0),
    };
  }

  contributionsCsv(id: string, from: string, to: string): string {
    const r = this.contributions(id, from, to);
    const major = (m: number) => {
      const t = fromMinor(m);
      return t.includes('.') ? t : `${t}.00`;
    };
    const out = [
      'Period,Branch,Employee code,Employee,Member number,Base,Employee share,Employer share,Total',
      ...r.rows.map((x) =>
        [
          x.period,
          x.branch_name,
          x.employee_code,
          x.employee_name,
          x.member_number ?? '',
          major(x.base_minor),
          major(x.employee_minor),
          major(x.employer_minor),
          major(x.employee_minor + x.employer_minor),
        ].join(','),
      ),
      `Total,,,,,,${major(r.employee_minor)},${major(r.employer_minor)},${major(r.employee_minor + r.employer_minor)}`,
    ];
    return out.join('\n') + '\n';
  }

  private findRun(id: string): PayrollRun {
    const r = this.runs.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Payroll run not found.');
    return r;
  }

  // ---- One-time pay (P1, API D105) ----

  private editableRun(id: string): PayrollRun {
    const run = this.findRun(id);
    if (run.status !== 'draft' && run.status !== 'computed')
      throw fail(409, 'run_not_editable', 'Reopen the run to change its one-time pay.');
    return run;
  }

  private runStaff(run: PayrollRun): { id: string; name: string; code: string }[] {
    if (run.branch_id !== 'b-main') return [];
    return STAFF.map(([name], i) => ({
      id: `emp-${i + 1}`,
      name,
      code: `EMP-${String(i + 1).padStart(3, '0')}`,
    }));
  }

  runAdjustments(id: string): RunAdjustments {
    const run = this.findRun(id);
    const computed = run.status !== 'draft';
    const applied = new Map<string, number>();
    for (const p of run.payslips)
      for (const l of this.slips.get(p.id)?.lines ?? [])
        if (l.ref_id) applied.set(l.ref_id, (applied.get(l.ref_id) ?? 0) + l.amount_minor);
    const items = this.adjustments
      .filter((a) => a.run_id === id)
      .sort(
        (a, b) =>
          a.employee_name.localeCompare(b.employee_name) ||
          a.created_at.localeCompare(b.created_at),
      )
      .map(({ run_id: _r, ...a }) => ({
        ...a,
        applied_minor: computed ? (applied.get(a.id) ?? 0) : null,
      }));
    const slipIds = new Set(run.payslips.map((p) => p.id));
    const recoveries: RecoveryRow[] = [];
    for (const l of this.loans) {
      if (l.start_period > run.period) continue;
      const before = this.recoveries
        .filter((r) => r.loan_id === l.id && !slipIds.has(r.slip_id))
        .reduce((a, r) => a + r.amount_minor, 0);
      const outstanding = l.principal_minor - before;
      const st = this.loanOut(l);
      if (outstanding <= 0 || st.status === 'cancelled') continue;
      const ov = this.overrides.find((o) => o.run_id === id && o.loan_id === l.id);
      recoveries.push({
        loan_id: l.id,
        employee_id: l.employee_id,
        employee_name: l.employee_name,
        employee_code: l.employee_code,
        kind: l.kind,
        installment_minor: l.installment_minor,
        outstanding_minor: outstanding,
        override_minor: ov?.amount_minor ?? null,
        note: ov?.note ?? '',
        planned_minor: Math.max(0, Math.min(ov?.amount_minor ?? l.installment_minor, outstanding)),
        recovered_minor: computed
          ? this.recoveries
              .filter((r) => r.loan_id === l.id && slipIds.has(r.slip_id))
              .reduce((a, r) => a + r.amount_minor, 0)
          : null,
      });
    }
    return {
      editable: run.status === 'draft' || run.status === 'computed',
      computed,
      items,
      recoveries,
      earnings_minor: items
        .filter((a) => a.kind === 'earning')
        .reduce((a, x) => a + x.amount_minor, 0),
      deductions_minor: items
        .filter((a) => a.kind === 'deduction')
        .reduce((a, x) => a + x.amount_minor, 0),
    };
  }

  private checkAdjustment(run: PayrollRun, a: AdjustmentInput, field: string) {
    const who = this.runStaff(run).find((e) => e.id === a.employee_id);
    if (!who)
      throw fail(
        422,
        'not_in_run',
        "This person isn't on this run's staff for the month.",
        `${field}employee_id`,
      );
    if (!categoriesOf(a.kind).includes(a.category))
      throw fail(
        422,
        'kind',
        "That category doesn't fit an earning or deduction.",
        `${field}category`,
      );
    if (!(a.amount_minor > 0))
      throw fail(422, 'min', 'Enter an amount above zero.', `${field}amount_minor`);
    return who;
  }

  private afterAdjust(run: PayrollRun): RunAdjustments {
    if (run.status === 'computed') this.compute(run);
    return this.runAdjustments(run.id);
  }

  addAdjustments(id: string, items: AdjustmentInput[]): RunAdjustments {
    const run = this.editableRun(id);
    if (this.adjustments.filter((a) => a.run_id === id).length + items.length > 2000)
      throw fail(409, 'too_many_adjustments', 'A run can hold up to 2000 one-time items.');
    const rows = items.map((a, i) => {
      const who = this.checkAdjustment(run, a, `items.${i}.`);
      return {
        ...a,
        label: a.label.trim() || CATEGORY_LABEL[a.category],
        is_taxable: a.kind === 'earning' && a.is_taxable,
        note: a.note.trim(),
        id: nid('adj'),
        run_id: id,
        employee_name: who.name,
        employee_code: who.code,
        applied_minor: null,
        created_at: new Date().toISOString(),
      };
    });
    this.adjustments.push(...rows);
    return this.afterAdjust(run);
  }

  updateAdjustment(id: string, adjId: string, a: AdjustmentInput): RunAdjustments {
    const run = this.editableRun(id);
    const cur = this.adjustments.find((x) => x.id === adjId && x.run_id === id);
    if (!cur) throw fail(404, 'not_found', 'One-time item not found.');
    const who = this.checkAdjustment(run, a, '');
    Object.assign(cur, {
      ...a,
      label: a.label.trim() || CATEGORY_LABEL[a.category],
      is_taxable: a.kind === 'earning' && a.is_taxable,
      note: a.note.trim(),
      employee_name: who.name,
      employee_code: who.code,
    });
    return this.afterAdjust(run);
  }

  deleteAdjustment(id: string, adjId: string): RunAdjustments {
    const run = this.editableRun(id);
    this.adjustments = this.adjustments.filter((x) => !(x.id === adjId && x.run_id === id));
    return this.afterAdjust(run);
  }

  importAdjustments(id: string, text: string): AdjustmentImport {
    const run = this.editableRun(id);
    return parseAdjustmentRows(csvRows(text), this.runStaff(run));
  }

  adjustmentTemplate(id: string): string {
    const run = this.findRun(id);
    return [
      'employee_code,employee_name,type,category,label,amount,taxable,note',
      ...this.runStaff(run).map((e) => `${e.code},${e.name},,,,,,`),
    ].join('\n');
  }

  setRecovery(id: string, loanId: string, amount: number | null, note: string): RunAdjustments {
    const run = this.editableRun(id);
    const row = this.runAdjustments(id).recoveries.find((r) => r.loan_id === loanId);
    if (!row) throw fail(404, 'not_found', 'Loan not found.');
    this.overrides = this.overrides.filter((o) => !(o.run_id === id && o.loan_id === loanId));
    if (amount !== null) {
      if (amount < 0) throw fail(422, 'min', "The amount can't be negative.", 'amount_minor');
      if (amount > row.outstanding_minor)
        throw fail(422, 'max', "That's more than the balance still owed.", 'amount_minor');
      this.overrides.push({ run_id: id, loan_id: loanId, amount_minor: amount, note: note.trim() });
    }
    return this.afterAdjust(run);
  }

  listRuns(year: number): PayrollRunSummary[] {
    return this.runs
      .filter((r) => r.period.startsWith(String(year)))
      .sort((a, b) => b.period.localeCompare(a.period))
      .map(
        ({
          skipped: _s,
          payslips: _p,
          note: _n,
          computed_at: _c,
          computed_by_name: _cb,
          approved_at: _a,
          approved_by_name: _ab,
          payment_ref: _pr,
          paid_by_name: _pb,
          locked_at: _l,
          ...sum
        }) => sum,
      );
  }

  getRun(id: string): PayrollRun {
    return this.findRun(id);
  }

  createRun(branchId: string, period: string, note?: string): PayrollRun {
    if (period > todayIso().slice(0, 7))
      throw fail(422, 'future_period', 'Payroll can’t be run for a month that hasn’t started.');
    if (this.runs.some((r) => r.branch_id === branchId && r.period === period))
      throw fail(409, 'run_exists', 'There’s already a payroll run for this branch and month.');
    const run: PayrollRun = {
      id: nid('run'),
      branch_id: branchId,
      branch_name: branchId === 'b-main' ? 'Main Campus' : 'North Campus',
      period,
      status: 'computed',
      employees: 0,
      gross_minor: 0,
      deductions_minor: 0,
      net_minor: 0,
      skipped_count: 0,
      paid_on: null,
      skipped: [],
      note: note || null,
      computed_at: null,
      computed_by_name: '',
      approved_at: null,
      approved_by_name: '',
      payment_ref: null,
      paid_by_name: '',
      locked_at: null,
      payslips: [],
    };
    this.compute(run);
    this.runs.push(run);
    return run;
  }

  recompute(id: string): PayrollRun {
    const run = this.findRun(id);
    if (run.status !== 'draft' && run.status !== 'computed')
      throw fail(409, 'invalid_status', `A run that is ${run.status} can’t be recomputed.`);
    this.compute(run);
    return run;
  }

  transition(id: string, action: RunAction): PayrollRun {
    const run = this.findRun(id);
    const need = { approve: 'computed', reopen: 'approved', lock: 'paid' }[action];
    if (run.status !== need)
      throw fail(409, 'invalid_status', `A run that is ${run.status} can’t do that.`);
    if (action === 'approve' && run.employees === 0)
      throw fail(422, 'empty_run', 'No payslips were computed.');
    if (action === 'reopen' && (run.paid_minor ?? 0) > 0)
      throw fail(
        409,
        'has_payments',
        'Some payslips are already paid, so the run can’t be reopened.',
      );
    if (action === 'lock' && (run.outstanding_minor ?? 0) > 0)
      throw fail(
        409,
        'pay_outstanding',
        'Pay or settle every payslip before locking. Held or part-paid pay is still owed.',
      );
    run.status = action === 'approve' ? 'approved' : action === 'reopen' ? 'computed' : 'locked';
    if (action === 'approve') {
      run.approved_at = new Date().toISOString();
      run.approved_by_name = 'Sana Malik';
    }
    if (action === 'reopen') {
      run.approved_at = null;
      run.approved_by_name = '';
    }
    if (action === 'lock') {
      run.locked_at = new Date().toISOString();
      if (this.slipOpts.email_on_lock) this.sendEmails(run);
    }
    for (const p of run.payslips) this.slips.get(p.id)!.run_status = run.status;
    return run;
  }

  pay(id: string, paidOn: string, reference?: string): PayrollRun {
    const run = this.findRun(id);
    if (run.status !== 'approved') throw fail(409, 'invalid_status', 'Approve the run first.');
    run.status = 'paid';
    run.paid_on = paidOn;
    run.payment_ref = reference || null;
    run.paid_by_name = 'Sana Malik';
    for (const p of run.payslips) {
      const sl = this.slips.get(p.id)!;
      sl.run_status = 'paid';
      if (sl.held) continue; // D109: held pay waits for release
      this.addPayment(sl, sl.net_minor - (sl.paid_minor ?? 0), paidOn, sl.pay_mode, reference);
      sl.paid_on = paidOn;
    }
    this.totals(run);
    return run;
  }

  deleteRun(id: string): void {
    const run = this.findRun(id);
    if (run.status !== 'draft' && run.status !== 'computed')
      throw fail(409, 'invalid_status', `A run that is ${run.status} can’t be deleted.`);
    const gone = new Set(run.payslips.map((p) => p.id));
    this.recoveries = this.recoveries.filter((r) => !gone.has(r.slip_id));
    this.releaseClaims(id);
    this.runs = this.runs.filter((r) => r.id !== id);
  }

  payslip(runId: string, id: string): Payslip {
    const sl = this.slips.get(id);
    if (!sl || sl.payroll_run_id !== runId) throw fail(404, 'not_found', 'Payslip not found.');
    return this.withExtras(sl);
  }

  bankCsv(id: string): string {
    const run = this.findRun(id);
    if (run.status === 'computed' || run.status === 'draft')
      throw fail(409, 'not_approved', 'Approve the run before downloading the bank file.');
    const rows = run.payslips
      .map((p) => this.slips.get(p.id)!)
      .filter((s) => s.pay_mode === 'bank' && !s.held && s.net_minor - (s.paid_minor ?? 0) > 0)
      .map((s) =>
        [
          s.employee_code,
          s.employee_name,
          s.account_title ?? s.employee_name,
          s.bank_name,
          s.account_number,
          ((s.net_minor - (s.paid_minor ?? 0)) / 100).toFixed(2),
          `Salary ${run.period}`,
        ].join(','),
      );
    return (
      [
        'Employee code,Employee name,Account title,Bank,Account number,Amount,Reference',
        ...rows,
      ].join('\n') + '\n'
    );
  }

  myPayslips(): MyPayslip[] {
    return [...this.slips.values()]
      .filter(
        (s) => s.employee_id === 'emp-9' && ['approved', 'paid', 'locked'].includes(s.run_status),
      )
      .sort((a, b) => b.period.localeCompare(a.period))
      .map((s) => ({
        id: s.id,
        period: s.period,
        run_status: s.run_status,
        paid_on: s.paid_on,
        branch_name: s.branch_name,
        gross_minor: s.gross_minor,
        deductions_minor: s.deductions_minor,
        net_minor: s.net_minor,
      }));
  }

  myPayslip(id: string): Payslip {
    const sl = this.slips.get(id);
    if (
      !sl ||
      sl.employee_id !== 'emp-9' ||
      !['approved', 'paid', 'locked'].includes(sl.run_status)
    )
      throw fail(404, 'not_found', 'Payslip not found.');
    return this.withExtras(sl);
  }

  account(employeeId: string): PayAccount {
    return (
      this.accounts.get(employeeId) ?? {
        pay_mode: 'cash',
        bank_name: null,
        account_title: null,
        account_number: null,
      }
    );
  }

  setAccount(employeeId: string, a: PayAccount): PayAccount {
    if (a.pay_mode === 'bank' && (!a.bank_name || !a.account_number))
      throw fail(422, 'validation_failed', 'Enter the bank and account number.');
    const out: PayAccount =
      a.pay_mode === 'bank'
        ? { ...a, account_number: a.account_number!.replace(/\s+/g, '').toUpperCase() }
        : { ...a, bank_name: null, account_number: null };
    this.accounts.set(employeeId, out);
    return out;
  }
  // ── Loans and tax (D051) ──

  private loanOut(l: (typeof this.loans)[number]): Loan {
    const recovered = this.recoveries
      .filter((r) => r.loan_id === l.id)
      .reduce((a, r) => a + r.amount_minor, 0);
    const outstanding = Math.max(0, l.principal_minor - recovered);
    return {
      ...l,
      status: l.cancelled_at ? 'cancelled' : outstanding === 0 ? 'completed' : 'active',
      recovered_minor: recovered,
      outstanding_minor: outstanding,
    };
  }

  private loanDetail(id: string): Loan {
    const l = this.loans.find((x) => x.id === id);
    if (!l) throw fail(404, 'not_found', 'Loan not found.');
    return {
      ...this.loanOut(l),
      recoveries: this.recoveries
        .filter((r) => r.loan_id === id)
        .sort((a, b) => a.period.localeCompare(b.period))
        .map((r) => ({
          period: r.period,
          amount_minor: r.amount_minor,
          run_status: this.slips.get(r.slip_id)?.run_status ?? 'computed',
        })),
    };
  }

  listLoans(f: { employee_id?: string; status?: string } = {}): Loan[] {
    return this.loans
      .map((l) => this.loanOut(l))
      .filter((l) => !f.employee_id || l.employee_id === f.employee_id)
      .filter((l) => !f.status || l.status === f.status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  getLoan(id: string): Loan {
    return this.loanDetail(id);
  }

  createLoan(input: LoanInput): Loan {
    const i = Number(input.employee_id.replace('emp-', '')) - 1;
    if (!STAFF[i]) throw fail(404, 'not_found', 'Employee not found.');
    const inst = input.kind === 'advance' ? input.principal_minor : input.installment_minor;
    if (input.kind === 'loan' && (!inst || inst > input.principal_minor))
      throw fail(422, 'validation_failed', 'The instalment can’t be more than the amount.');
    const l = {
      id: nid('loan'),
      employee_id: input.employee_id,
      employee_name: STAFF[i][0],
      employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
      kind: input.kind,
      principal_minor: input.principal_minor,
      installment_minor: inst,
      start_period: input.start_period,
      reason: input.reason?.trim() || null,
      created_at: new Date().toISOString(),
      cancelled_at: null,
    };
    this.loans.push(l);
    return this.loanDetail(l.id);
  }

  cancelLoan(id: string): Loan {
    const l = this.loans.find((x) => x.id === id);
    if (!l) throw fail(404, 'not_found', 'Loan not found.');
    if (this.loanOut(l).status !== 'active')
      throw fail(409, 'invalid_status', 'Only an active loan can be cancelled.');
    l.cancelled_at = new Date().toISOString();
    return this.loanDetail(id);
  }

  // ── Reimbursement claims (P7, API D111) ──

  private releaseClaims(runId: string): void {
    for (const c of this.claimList.filter((x) => x.payroll_run_id === runId)) {
      c.payroll_run_id = null;
      c.slip_id = null;
    }
  }

  private claimOut(c: StoredClaim, receipts = false): Claim {
    const { status, slip_id, receipt_ids, ...rest } = c;
    let state: ClaimState = status;
    let paidOn = c.paid_on;
    const slip = slip_id ? this.slips.get(slip_id) : undefined;
    if (status === 'approved' && c.payroll_run_id) {
      state = slip && (slip.paid_minor ?? 0) >= slip.net_minor ? 'paid' : 'in_payroll';
      if (state === 'paid') paidOn = slip?.payments?.at(-1)?.paid_on ?? slip?.paid_on ?? null;
    }
    const run = c.payroll_run_id ? this.runs.find((r) => r.id === c.payroll_run_id) : undefined;
    return {
      ...rest,
      state,
      paid_on: paidOn,
      run_period: run?.period ?? slip?.period ?? null,
      receipt_count: receipt_ids.length,
      ...(receipts ? { receipts: receipt_ids.map((id) => this.receiptOut(id)) } : {}),
    };
  }

  private receiptOut(id: string) {
    const f = this.claimFiles.get(id)!;
    return { file_id: f.id, file_name: f.file_name, mime: f.mime, size_bytes: f.size_bytes };
  }

  private findClaim(id: string, mine = false): StoredClaim {
    const c = this.claimList.find((x) => x.id === id && (!mine || x.employee_id === 'emp-9'));
    if (!c) throw fail(404, 'not_found', 'Claim not found.');
    return c;
  }

  claims(f: { state?: ClaimState | ''; employee_id?: string } = {}): Claim[] {
    return this.claimList
      .map((c) => this.claimOut(c))
      .filter((c) => !f.state || c.state === f.state)
      .filter((c) => !f.employee_id || c.employee_id === f.employee_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  claim(id: string): Claim {
    return this.claimOut(this.findClaim(id), true);
  }

  myClaims(): Claim[] {
    return this.claims({ employee_id: 'emp-9' });
  }

  myClaim(id: string): Claim {
    return this.claimOut(this.findClaim(id, true), true);
  }

  registerReceipt(name: string, mime: string, size: number): ClaimFile {
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime))
      throw fail(422, 'mime_not_allowed', 'Receipts are PDFs or images (JPG, PNG, WebP).');
    if (size > 10 * 1024 * 1024) throw fail(422, 'too_large', 'Each receipt can be up to 10 MB.');
    const f = { id: nid('rcpt'), file_name: name, mime, size_bytes: size };
    this.claimFiles.set(f.id, f);
    return f;
  }

  submitClaim(input: ClaimInput): Claim {
    const bad = claimProblem(input, todayIso());
    if (bad) throw fail(422, 'validation_failed', bad.message, bad.field);
    const ids = [...new Set(input.receipts ?? [])];
    if (ids.some((id) => !this.claimFiles.has(id)))
      throw fail(422, 'validation_failed', 'A receipt wasn’t found; upload it again.', 'receipts');
    const c: StoredClaim = {
      id: nid('claim'),
      employee_id: 'emp-9',
      employee_name: STAFF[8][0],
      employee_code: 'EMP-009',
      category: input.category,
      title: input.title.trim(),
      expense_date: input.expense_date,
      amount_minor: input.amount_minor,
      note: input.note?.trim() || null,
      status: 'submitted',
      approved_minor: null,
      pay_via: null,
      decided_at: null,
      decision_note: null,
      payroll_run_id: null,
      slip_id: null,
      paid_on: null,
      paid_mode: null,
      payment_ref: null,
      receipt_ids: ids,
      created_at: new Date().toISOString(),
    };
    this.claimList.push(c);
    return this.claimOut(c, true);
  }

  withdrawClaim(id: string): Claim {
    const c = this.findClaim(id, true);
    if (c.status !== 'submitted')
      throw fail(409, 'invalid_status', 'Only a claim waiting for a decision can be withdrawn.');
    c.status = 'cancelled';
    return this.claimOut(c, true);
  }

  decideClaim(id: string, input: ClaimDecision): Claim {
    const c = this.findClaim(id);
    if (c.status !== 'submitted')
      throw fail(409, 'invalid_status', 'Only a claim waiting for a decision can be changed.');
    if (c.employee_id === 'emp-9') throw fail(403, 'own_claim', 'You can’t decide your own claim.');
    const note = input.note?.trim() || null;
    if (!input.approve && !note)
      throw fail(422, 'validation_failed', 'Say why the claim is rejected.', 'note');
    const amount = input.approved_minor ?? c.amount_minor;
    if (input.approve && (amount <= 0 || amount > c.amount_minor))
      throw fail(
        422,
        'validation_failed',
        'You can’t approve more than was claimed.',
        'approved_minor',
      );
    c.status = input.approve ? 'approved' : 'rejected';
    c.approved_minor = input.approve ? amount : null;
    c.pay_via = input.approve ? (input.pay_via ?? 'payroll') : null;
    c.decision_note = note;
    c.decided_at = new Date().toISOString();
    return this.claimOut(c, true);
  }

  payClaim(id: string, input: ClaimPayment): Claim {
    const c = this.findClaim(id);
    if (c.status !== 'approved' || c.payroll_run_id)
      throw fail(
        409,
        'not_payable',
        'Only an approved claim that no payroll run carries can be paid from Accounts.',
      );
    if (input.paid_on > todayIso())
      throw fail(422, 'validation_failed', 'The payment date can’t be in the future.', 'paid_on');
    c.status = 'paid';
    c.pay_via = 'accounts';
    c.paid_on = input.paid_on;
    c.paid_mode = input.mode;
    c.payment_ref = input.reference?.trim() || null;
    return this.claimOut(c, true);
  }

  receiptLink(id: string, fileId: string, mine: boolean): ReceiptLink {
    const c = this.findClaim(id, mine);
    if (!c.receipt_ids.includes(fileId)) throw fail(404, 'not_found', 'Receipt not found.');
    return {
      file_name: this.claimFiles.get(fileId)!.file_name,
      url: '',
      expires_at: new Date().toISOString(),
    };
  }

  myLoans(): Loan[] {
    return this.listLoans({ employee_id: 'emp-9' });
  }

  private table(year: number): TaxTable {
    const from = `${year}-${String(this.fyStart).padStart(2, '0')}`;
    return {
      fiscal_year: year,
      label: fiscalYearLabel(year, this.fyStart),
      start_month: this.fyStart,
      from,
      to: shiftMonth(from, 11),
      slabs: (this.slabs.get(year) ?? []).map((x) => ({ ...x })),
    };
  }

  taxSlabs(year?: number): TaxTable {
    return this.table(year ?? fiscalYearOf(todayIso(), this.fyStart));
  }

  attendanceRules(): AttendanceRules {
    return { ...this.rules };
  }

  setAttendanceRules(rules: AttendanceRules): AttendanceRules {
    const bad = attendanceRulesProblem(rules);
    if (bad) throw fail(422, 'validation_failed', bad.message, bad.field);
    const comp =
      rules.overtime_basis === 'component'
        ? this.components.find((c) => c.id === rules.overtime_component_id)
        : null;
    if (
      rules.overtime_basis === 'component' &&
      (!comp || comp.kind !== 'earning' || !comp.is_active)
    )
      throw fail(
        422,
        'validation_failed',
        'Choose an active earning component.',
        'overtime_component_id',
      );
    this.rules = {
      ...rules,
      overtime_component_id:
        rules.overtime_basis === 'component' ? rules.overtime_component_id : null,
      overtime_hourly_minor: rules.overtime_basis === 'hourly' ? rules.overtime_hourly_minor : null,
    };
    return { ...this.rules };
  }

  setTaxSlabs(year: number, slabs: TaxSlab[]): TaxTable {
    const bad = slabProblem(slabs);
    if (bad) throw fail(422, 'validation_failed', bad.message);
    this.slabs.set(
      year,
      slabs.map((x) => ({ ...x })),
    );
    return this.table(year);
  }

  taxCertificate(employeeId: string | null, year?: number): TaxCertificate {
    const emp = employeeId ?? 'emp-9';
    const i = Number(emp.replace('emp-', '')) - 1;
    if (!STAFF[i]) throw fail(404, 'not_found', 'Employee not found.');
    const t = this.taxSlabs(year);
    const months = [...this.slips.values()]
      .filter(
        (sl) =>
          sl.employee_id === emp &&
          (sl.run_status === 'paid' || sl.run_status === 'locked') &&
          sl.period >= t.from &&
          sl.period <= t.to,
      )
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((sl) => ({
        period: sl.period,
        gross_minor: sl.gross_minor,
        taxable_minor: this.taxable.get(sl.id) ?? 0,
        tax_minor: sl.lines.filter((l) => l.code === 'TAX').reduce((a, l) => a + l.amount_minor, 0),
      }));
    const sum = (k: 'gross_minor' | 'taxable_minor' | 'tax_minor') =>
      months.reduce((a, m) => a + m[k], 0);
    return {
      employee_id: emp,
      employee_name: STAFF[i][0],
      employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
      fiscal_year: t.fiscal_year,
      label: t.label,
      from: t.from,
      to: t.to,
      months,
      gross_minor: sum('gross_minor'),
      taxable_minor: sum('taxable_minor'),
      tax_minor: sum('tax_minor'),
    };
  }
}

function shiftMonth(period: string, n: number): string {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 12);
}
