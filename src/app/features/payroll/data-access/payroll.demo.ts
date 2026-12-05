import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  computeSalary,
  isBreakdown,
  type EmployeeSalary,
  type RegisterFilter,
  type SalaryComponent,
  type SalaryComponentInput,
  type SalaryRegister,
  type SalaryRevision,
  type SalaryRevisionInput,
  type SalaryStructure,
  type SalaryStructureInput,
} from './payroll.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

/** Same names and ids as the staff demo. */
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

  constructor() {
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
        branch_id: 'branch-main',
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
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 12);
}
