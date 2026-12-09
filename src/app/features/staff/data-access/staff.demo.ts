import { HttpErrorResponse } from '@angular/common/http';
import type { ListResponse } from '../../../core/http/api.models';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  Contract,
  ContractInput,
  Department,
  Designation,
  Employee,
  EmployeeDocument,
  EmployeeExit,
  EmployeeInput,
  ExitInput,
  SettlementStatus,
  EmployeeStatus,
  EmployeeSummary,
  SectionRef,
  StaffFilters,
  TeacherAssignment,
} from './staff.models';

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

let seq = 900;
const nid = (p: string) => `${p}-${++seq}`;

const DEPARTMENTS: Department[] = [
  ['dep-acad', 'Academics', 'ACAD'],
  ['dep-sci', 'Science', 'SCI'],
  ['dep-admin', 'Administration', 'ADMIN'],
  ['dep-acc', 'Accounts', 'ACC'],
  ['dep-sup', 'Support', 'SUP'],
].map(([id, name, code]) => ({ id, name, code, head_employee_id: null }));

const DESIGNATIONS: Designation[] = [
  ['des-prin', 'Principal', 'PRIN', false],
  ['des-st', 'Senior Teacher', 'ST', true],
  ['des-t', 'Teacher', 'T', true],
  ['des-hos', 'Head of Science', 'HOS', true],
  ['des-coach', 'Sports Coach', 'COACH', true],
  ['des-acc', 'Accountant', 'ACC', false],
  ['des-clerk', 'Clerk', 'CLERK', false],
  ['des-drv', 'Driver', 'DRV', false],
  ['des-grd', 'Security Guard', 'GRD', false],
].map(([id, name, code, t]) => ({
  id: id as string,
  name: name as string,
  code: code as string,
  is_teaching: t as boolean,
}));

/** Same people and IDs as the academics demo (emp-1…emp-8 teach there). */
const SEED: [string, string, string, string, string, 'male' | 'female', string][] = [
  ['Ayesha', 'Khan', 'des-st', 'dep-acad', '2016-08-01', 'female', 'permanent'],
  ['Bilal', 'Ahmed', 'des-t', 'dep-acad', '2019-03-15', 'male', 'permanent'],
  ['Fatima', 'Noor', 'des-t', 'dep-acad', '2020-08-10', 'female', 'permanent'],
  ['Hamza', 'Raza', 'des-t', 'dep-acad', '2021-04-01', 'male', 'contract'],
  ['Mariam', 'Siddiqui', 'des-hos', 'dep-sci', '2015-01-05', 'female', 'permanent'],
  ['Usman', 'Tariq', 'des-t', 'dep-acad', '2022-08-01', 'male', 'probation'],
  ['Zainab', 'Ali', 'des-t', 'dep-sci', '2023-02-20', 'female', 'contract'],
  ['Omar', 'Farooq', 'des-coach', 'dep-acad', '2018-09-01', 'male', 'visiting'],
  ['Sana', 'Malik', 'des-prin', 'dep-admin', '2012-04-01', 'female', 'permanent'],
  ['Kashif', 'Iqbal', 'des-acc', 'dep-acc', '2017-06-12', 'male', 'permanent'],
  ['Nadia', 'Hussain', 'des-clerk', 'dep-admin', '2021-11-01', 'female', 'permanent'],
  ['Rashid', 'Mehmood', 'des-drv', 'dep-sup', '2019-07-01', 'male', 'contract'],
  ['Imtiaz', 'Ali', 'des-grd', 'dep-sup', '2020-01-15', 'male', 'contract'],
  ['Sadia', 'Parveen', 'des-t', 'dep-acad', '2024-08-05', 'female', 'probation'],
];

/** Mirrors the academics demo's current-year sections and who teaches what. */
const CLASSES = [
  ['cls-nur', 'Nursery', 'nur', ['A']],
  ['cls-prep', 'Prep', 'prep', ['A']],
  ['cls-1', 'Class 1', 'c1', ['A', 'B']],
  ['cls-2', 'Class 2', 'c2', ['A', 'B']],
  ['cls-3', 'Class 3', 'c3', ['A', 'B']],
  ['cls-4', 'Class 4', 'c4', ['A', 'B']],
  ['cls-5', 'Class 5', 'c5', ['A', 'B']],
  ['cls-6', 'Class 6', 'c6', ['A']],
] as const;
const SECTIONS: SectionRef[] = CLASSES.flatMap(([cid, cname, code, secs]) =>
  secs.map((n) => ({
    id: `sec-${code}-${n.toLowerCase()}`,
    name: n,
    class_id: cid,
    class_name: cname,
    class_teacher_id: null as string | null,
  })),
).map((s, i) => ({ ...s, class_teacher_id: `emp-${(i % 7) + 1}` }));

const SUBJECTS: [string, string, string][] = [
  ['sub-eng', 'English', 'emp-1'],
  ['sub-urd', 'Urdu', 'emp-2'],
  ['sub-mat', 'Mathematics', 'emp-3'],
  ['sub-sst', 'Social Studies', 'emp-4'],
  ['sub-sci', 'Science', 'emp-5'],
  ['sub-isl', 'Islamiat', 'emp-6'],
  ['sub-cmp', 'Computer', 'emp-7'],
  ['sub-pe', 'Physical Education', 'emp-8'],
];

type Stored = Employee;

export class StaffDemoBackend {
  employees: Stored[] = [];
  private codeSeq = SEED.length;

  constructor() {
    SEED.forEach(([first, last, des, dep, joined, gender, type], i) => {
      const id = `emp-${i + 1}`;
      const d = DESIGNATIONS.find((x) => x.id === des)!;
      this.employees.push({
        id,
        branch_id: 'b-main',
        employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
        first_name: first,
        last_name: last,
        full_name: `${first} ${last}`,
        phone: `0300-55${String(10000 + i * 137).slice(-5)}`,
        email:
          d.is_teaching || des === 'des-prin' || des === 'des-acc'
            ? `${first.toLowerCase()}@greenfield.edu.pk`
            : null,
        department_id: dep,
        department_name: DEPARTMENTS.find((x) => x.id === dep)!.name,
        designation_id: des,
        designation_name: d.name,
        employment_type: type as Employee['employment_type'],
        is_teaching: d.is_teaching,
        joining_date: joined,
        status: i === 6 ? 'on_leave' : 'active',
        user_id: des === 'des-prin' ? 'usr-owner' : null,
        photo_file_id: null,
        created_at: `${joined}T09:00:00Z`,
        gender,
        dob: `${1975 + ((i * 3) % 22)}-${String((i % 12) + 1).padStart(2, '0')}-15`,
        national_id: `35202-${String(1234567 + i * 7919).slice(0, 7)}-${i % 10}`,
        address: { line1: `House ${12 + i}, Block ${'ABCDEFG'[i % 7]}`, city: 'Lahore' },
        exit_date: null,
        qualifications: d.is_teaching
          ? [
              {
                degree: i % 3 ? 'M.A. English' : 'M.Sc. Mathematics',
                institution: 'University of the Punjab',
                year: String(2005 + (i % 12)),
              },
              {
                degree: 'B.Ed.',
                institution: 'Allama Iqbal Open University',
                year: String(2008 + (i % 10)),
              },
            ]
          : [],
        emergency_contact: {
          name: `${last} family`,
          phone: `0321-44${String(20000 + i * 311).slice(-5)}`,
          relationship: 'Spouse',
        },
        updated_at: `${joined}T09:00:00Z`,
      });
    });
    // One leaver, so the status filter has something to show.
    this.employees.push({
      ...this.employees[1],
      id: 'emp-old',
      employee_code: 'EMP-000',
      first_name: 'Tahir',
      last_name: 'Javed',
      full_name: 'Tahir Javed',
      status: 'resigned',
      joining_date: '2014-08-01',
      exit_date: '2023-06-30',
      created_at: '2014-08-01T09:00:00Z',
    });
  }

  departments(): Department[] {
    return DEPARTMENTS;
  }

  designations(): Designation[] {
    return DESIGNATIONS;
  }

  list(
    f: Partial<StaffFilters> & { branch_id?: string },
    limit: number,
    cursor?: string,
  ): ListResponse<EmployeeSummary> {
    const q = (f.q ?? '').trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const rows = this.employees
      .filter((e) => !f.branch_id || e.branch_id === f.branch_id)
      .filter((e) => !f.department_id || e.department_id === f.department_id)
      .filter((e) => !f.designation_id || e.designation_id === f.designation_id)
      .filter((e) => !f.status || e.status === f.status)
      .filter((e) => !f.is_teaching || String(e.is_teaching) === f.is_teaching)
      .filter(
        (e) =>
          !q ||
          e.full_name.toLowerCase().includes(q) ||
          e.employee_code.toLowerCase().includes(q) ||
          (e.email ?? '').toLowerCase().includes(q) ||
          (digits.length >= 3 && (e.phone ?? '').replace(/\D/g, '').includes(digits)),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const start = cursor ? Number(cursor) : 0;
    const page = rows.slice(start, start + limit);
    const more = start + limit < rows.length;
    return {
      data: page.map((e) => this.summary(e)),
      meta: { has_more: more, next_cursor: more ? String(start + limit) : undefined, limit },
    };
  }

  get(id: string): Employee {
    const e = this.employees.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Employee not found.');
    return e;
  }

  create(req: EmployeeInput): Employee {
    if (!req.first_name?.trim())
      throw fail(422, 'required', 'First name is required.', 'first_name');
    const code =
      req.employee_code?.trim().toUpperCase() || `EMP-${String(++this.codeSeq).padStart(3, '0')}`;
    if (this.employees.some((e) => e.employee_code === code))
      throw fail(409, 'employee_code_taken', 'Another employee already uses this code.');
    const now = new Date().toISOString();
    const e: Stored = {
      id: nid('emp'),
      branch_id: req.branch_id ?? 'b-main',
      employee_code: code,
      first_name: req.first_name.trim(),
      last_name: req.last_name?.trim() ?? '',
      full_name: '',
      phone: null,
      email: null,
      department_id: null,
      designation_id: null,
      employment_type: 'permanent',
      is_teaching: false,
      joining_date: req.joining_date ?? now.slice(0, 10),
      status: 'active',
      user_id: null,
      photo_file_id: null,
      created_at: now,
      gender: null,
      dob: null,
      national_id: null,
      address: null,
      exit_date: null,
      qualifications: [],
      emergency_contact: null,
      updated_at: now,
    };
    this.apply(e, req, true);
    this.employees.push(e);
    return e;
  }

  update(id: string, patch: EmployeeInput): Employee {
    const e = this.get(id);
    this.apply(e, patch, false);
    e.updated_at = new Date().toISOString();
    return e;
  }

  setStatus(id: string, status: EmployeeStatus, exitDate?: string): Employee {
    const e = this.get(id);
    const leaving = status === 'resigned' || status === 'terminated';
    this.seedRecords(e);
    if (!leaving && this.exits.has(id))
      throw fail(409, 'exit_recorded', 'This person has a recorded exit; undo the exit instead.');
    if (leaving && !exitDate)
      throw fail(422, 'required', 'An exit date is required when someone leaves.', 'exit_date');
    if (leaving && exitDate! < e.joining_date)
      throw fail(422, 'after', "Exit date can't be before the joining date.", 'exit_date');
    Object.assign(e, { status, exit_date: leaving ? exitDate : null });
    return e;
  }

  assignments(employeeId: string, yearId?: string): TeacherAssignment[] {
    if (yearId && yearId !== 'y-2627') return [];
    const subj = SUBJECTS.find(([, , emp]) => emp === employeeId);
    if (!subj) return [];
    return SECTIONS.filter((s) => ['cls-3', 'cls-4', 'cls-5', 'cls-6'].includes(s.class_id))
      .filter((s) => !(s.class_id === 'cls-6' && subj[0] === 'sub-sci'))
      .map((s) => ({
        id: `ta-${s.id}-${subj[0]}`,
        academic_year_id: 'y-2627',
        section_id: s.id,
        section_name: s.name,
        class_id: s.class_id,
        class_name: s.class_name!,
        subject_id: subj[0],
        subject_name: subj[1],
        employee_id: employeeId,
        employee_name: this.get(employeeId).full_name,
      }));
  }

  sections(yearId?: string): SectionRef[] {
    return !yearId || yearId === 'y-2627' ? SECTIONS : [];
  }

  private apply(e: Stored, req: EmployeeInput, creating: boolean): void {
    const s = (v: string | undefined) => (v === undefined ? undefined : v.trim() || null);
    if (req.employee_code && !creating) e.employee_code = req.employee_code.trim().toUpperCase();
    if (req.first_name !== undefined) e.first_name = req.first_name.trim();
    if (req.last_name !== undefined) e.last_name = req.last_name.trim();
    e.full_name = `${e.first_name} ${e.last_name}`.trim();
    if (req.gender !== undefined) e.gender = req.gender || null;
    for (const k of ['dob', 'national_id', 'phone', 'email'] as const)
      if (req[k] !== undefined) e[k] = s(req[k]) ?? null;
    if (req.address !== undefined) e.address = req.address;
    if (req.qualifications !== undefined) e.qualifications = req.qualifications;
    if (req.emergency_contact !== undefined) e.emergency_contact = req.emergency_contact;
    if (req.employment_type) e.employment_type = req.employment_type;
    if (req.joining_date) e.joining_date = req.joining_date;
    if (req.department_id !== undefined) {
      const d = DEPARTMENTS.find((x) => x.id === req.department_id);
      if (req.department_id && !d)
        throw fail(422, 'exists', 'Department not found.', 'department_id');
      e.department_id = d?.id ?? null;
      e.department_name = d?.name;
    }
    let derived: boolean | undefined;
    if (req.designation_id !== undefined) {
      const d = DESIGNATIONS.find((x) => x.id === req.designation_id);
      if (req.designation_id && !d)
        throw fail(422, 'exists', 'Designation not found.', 'designation_id');
      e.designation_id = d?.id ?? null;
      e.designation_name = d?.name;
      derived = d?.is_teaching ?? false;
    }
    // Like the backend: an explicit flag wins, else a new designation sets it.
    if (req.is_teaching !== undefined) e.is_teaching = req.is_teaching;
    else if (derived !== undefined) e.is_teaching = derived;
    if (req.reports_to_id !== undefined) {
      const m = this.employees.find((x) => x.id === req.reports_to_id);
      if (req.reports_to_id && !m)
        throw fail(422, 'exists', 'Pick a current employee.', 'reports_to_id');
      if (m && m.id === e.id)
        throw fail(422, 'self', "Someone can't report to themselves.", 'reports_to_id');
      for (let up = m; up; up = this.employees.find((x) => x.id === up!.reports_to_id))
        if (up.reports_to_id === e.id)
          throw fail(422, 'loop', 'That manager already reports to this person.', 'reports_to_id');
      e.reports_to_id = m?.id ?? null;
      e.reports_to_name = m?.full_name;
    }
  }

  private summary(e: Stored): EmployeeSummary {
    const {
      gender: _g,
      dob: _d,
      national_id: _n,
      address: _a,
      exit_date: _x,
      qualifications: _q,
      emergency_contact: _c,
      updated_at: _u,
      ...s
    } = e;
    return s;
  }

  // ── HR records (D048) ──

  private contractsBy = new Map<string, Contract[]>();
  private docsBy = new Map<string, EmployeeDocument[]>();
  private exits = new Map<string, EmployeeExit & { previous: EmployeeStatus }>();

  private seedRecords(e: Employee): Contract[] {
    let list = this.contractsBy.get(e.id);
    if (list) return list;
    const pay = 6500000 + (Number(e.id.replace(/\D/g, '')) || 0) * 350000;
    const mk = (
      type: Contract['type'],
      start: string,
      end: string | null,
      salary: number,
    ): Contract => ({
      id: nid('ctr'),
      type,
      start_date: start,
      end_date: end,
      salary_minor: salary,
      terms: null,
      file_id: null,
      is_current: false,
      created_at: `${start}T09:00:00Z`,
    });
    list =
      e.id === 'emp-1'
        ? [
            mk('probation', e.joining_date, addDays(e.joining_date, 180), 5500000),
            mk('permanent', addDays(e.joining_date, 181), e.exit_date, pay),
          ]
        : [mk(e.employment_type, e.joining_date, e.exit_date, pay)];
    if (e.id === 'emp-1') list[1].terms = 'Three months’ notice either side.';
    this.contractsBy.set(e.id, list);
    if (e.id === 'emp-1')
      this.docsBy.set(e.id, [
        this.doc('national_id', 'ayesha-cnic.pdf', true),
        this.doc('degree', 'ma-english-degree.pdf', false),
      ]);
    if (e.id === 'emp-old' && !this.exits.has(e.id))
      this.exits.set(e.id, {
        kind: 'resignation',
        notice_date: '2023-05-31',
        last_working_day: '2023-06-30',
        reason: 'Joined a school in Islamabad.',
        settlement_status: 'settled',
        settlement_note: 'Final salary and leave encashment paid.',
        settled_by_name: 'Kashif Iqbal',
        settled_at: '2023-07-05T10:00:00Z',
        recorded_by_name: 'Sana Malik',
        created_at: '2023-05-31T10:00:00Z',
        previous: 'active',
      });
    return list;
  }

  private doc(type: EmployeeDocument['type'], name: string, verified: boolean): EmployeeDocument {
    return {
      id: nid('edoc'),
      type,
      file_id: nid('f'),
      file_name: name,
      mime: 'application/pdf',
      size_bytes: 180_000,
      verified_by: verified ? 'usr-owner' : null,
      verified_by_name: verified ? 'Sana Malik' : undefined,
      verified_at: verified ? '2024-01-10T09:00:00Z' : null,
      created_at: '2024-01-09T09:00:00Z',
    };
  }

  private withCurrent(list: Contract[]): Contract[] {
    const today = todayIso();
    return [...list]
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((c) => ({
        ...c,
        is_current: c.start_date <= today && (!c.end_date || c.end_date >= today),
      }));
  }

  private syncType(e: Employee): void {
    const cur = this.withCurrent(this.seedRecords(e)).find((c) => c.is_current);
    if (cur) e.employment_type = cur.type;
  }

  contracts(id: string): Contract[] {
    return this.withCurrent(this.seedRecords(this.get(id)));
  }

  saveContract(id: string, contractId: string | null, input: ContractInput): Contract {
    const e = this.get(id);
    const list = this.seedRecords(e);
    if (input.end_date && input.end_date < input.start_date)
      throw fail(422, 'after', 'The contract ends before it starts.', 'end_date');
    if (input.start_date < e.joining_date)
      throw fail(422, 'after', 'A contract can’t start before the joining date.', 'start_date');
    if (!contractId) {
      const open = list.find((c) => !c.end_date && c.start_date < input.start_date);
      if (open) open.end_date = addDays(input.start_date, -1);
    }
    const end = input.end_date ?? '9999-12-31';
    if (
      list.some(
        (c) =>
          c.id !== contractId &&
          c.start_date <= end &&
          (c.end_date ?? '9999-12-31') >= input.start_date,
      )
    )
      throw fail(
        409,
        'contract_overlap',
        'This contract overlaps another contract of the same person.',
      );
    const fields = {
      type: input.type,
      start_date: input.start_date,
      end_date: input.end_date ?? null,
      salary_minor: input.salary_minor ?? null,
      terms: input.terms ?? null,
      file_id: input.file_id ?? null,
    };
    let c = list.find((x) => x.id === contractId);
    if (contractId && !c) throw fail(404, 'not_found', 'Contract not found.');
    if (c) Object.assign(c, fields);
    else {
      c = { id: nid('ctr'), ...fields, is_current: false, created_at: new Date().toISOString() };
      list.push(c);
    }
    this.syncType(e);
    return this.contracts(id).find((x) => x.id === c!.id)!;
  }

  deleteContract(id: string, contractId: string): null {
    const e = this.get(id);
    this.contractsBy.set(
      id,
      this.seedRecords(e).filter((c) => c.id !== contractId),
    );
    this.syncType(e);
    return null;
  }

  documents(id: string): EmployeeDocument[] {
    this.seedRecords(this.get(id));
    return this.docsBy.get(id) ?? [];
  }

  addDocument(
    id: string,
    type: string,
    _fileId: string,
    file: { name: string; size: number; type: string },
  ): EmployeeDocument {
    const d = {
      ...this.doc(type as EmployeeDocument['type'], file.name, false),
      mime: file.type || 'application/pdf',
      size_bytes: file.size,
      created_at: new Date().toISOString(),
    };
    this.docsBy.set(id, [...this.documents(id), d]);
    return d;
  }

  verifyDocument(id: string, docId: string): EmployeeDocument {
    const d = this.documents(id).find((x) => x.id === docId);
    if (!d) throw fail(404, 'not_found', 'Document not found.');
    if (!d.verified_at)
      Object.assign(d, {
        verified_by: 'usr-owner',
        verified_by_name: 'Sana Malik',
        verified_at: new Date().toISOString(),
      });
    return d;
  }

  removeDocument(id: string, docId: string): null {
    this.docsBy.set(
      id,
      this.documents(id).filter((d) => d.id !== docId),
    );
    return null;
  }

  exit(id: string): EmployeeExit | null {
    this.seedRecords(this.get(id));
    const x = this.exits.get(id);
    if (!x) return null;
    const { previous: _p, ...out } = x;
    return out;
  }

  recordExit(id: string, input: ExitInput): EmployeeExit {
    const e = this.get(id);
    if (this.exits.has(id) || e.status === 'resigned' || e.status === 'terminated')
      throw fail(409, 'already_exited', 'An exit is already recorded for this person.');
    if (input.last_working_day < e.joining_date)
      throw fail(
        422,
        'after',
        'The last working day can’t be before the joining date.',
        'last_working_day',
      );
    if (input.notice_date && input.notice_date > input.last_working_day)
      throw fail(422, 'before', 'Notice can’t be given after the last working day.', 'notice_date');
    this.exits.set(id, {
      kind: input.kind,
      notice_date: input.notice_date ?? null,
      last_working_day: input.last_working_day,
      reason: input.reason ?? null,
      settlement_status: 'pending',
      settlement_note: null,
      settled_at: null,
      recorded_by_name: 'Sana Malik',
      created_at: new Date().toISOString(),
      previous: e.status,
    });
    for (const c of this.seedRecords(e))
      if (
        c.start_date <= input.last_working_day &&
        (!c.end_date || c.end_date > input.last_working_day)
      )
        c.end_date = input.last_working_day;
    Object.assign(e, {
      status: input.kind === 'termination' ? 'terminated' : 'resigned',
      exit_date: input.last_working_day,
    });
    return { ...this.exit(id)!, leave_cancelled: 0 };
  }

  settleExit(id: string, status: SettlementStatus, note?: string): EmployeeExit {
    const x = this.exits.get(id);
    if (!x) throw fail(404, 'not_found', 'Exit not found.');
    Object.assign(x, {
      settlement_status: status,
      settlement_note: note || null,
      settled_by_name: status === 'pending' ? undefined : 'Sana Malik',
      settled_at: status === 'pending' ? null : new Date().toISOString(),
    });
    return this.exit(id)!;
  }

  undoExit(id: string): Employee {
    const e = this.get(id);
    const x = this.exits.get(id);
    if (!x) throw fail(404, 'not_found', 'Exit not found.');
    if (x.settlement_status !== 'pending')
      throw fail(409, 'exit_settled', 'The final settlement is done; the exit can’t be undone.');
    this.exits.delete(id);
    Object.assign(e, { status: x.previous, exit_date: null });
    return e;
  }
}
