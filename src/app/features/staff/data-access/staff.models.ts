/** Staff directory and profiles (M06 basic, backend 1.8). */

export type EmployeeStatus = 'active' | 'on_leave' | 'resigned' | 'terminated';
export type EmploymentType = 'permanent' | 'contract' | 'visiting' | 'probation';
export type Gender = 'male' | 'female' | 'other';

export const EMPLOYEE_STATUS: Record<
  EmployeeStatus,
  { label: string; tone: 'success' | 'info' | 'neutral' | 'danger' }
> = {
  active: { label: 'Active', tone: 'success' },
  on_leave: { label: 'On leave', tone: 'info' },
  resigned: { label: 'Resigned', tone: 'neutral' },
  terminated: { label: 'Terminated', tone: 'danger' },
};

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: 'permanent', label: 'Permanent' },
  { value: 'contract', label: 'Contract' },
  { value: 'probation', label: 'Probation' },
  { value: 'visiting', label: 'Visiting' },
];

export const TYPE_LABEL = Object.fromEntries(
  EMPLOYMENT_TYPES.map((t) => [t.value, t.label]),
) as Record<EmploymentType, string>;

export interface Department {
  id: string;
  name: string;
  code: string;
  head_employee_id: string | null;
}

export interface Designation {
  id: string;
  name: string;
  code: string;
  is_teaching: boolean;
}

export interface EmployeeSummary {
  id: string;
  branch_id: string;
  employee_code: string;
  full_name: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  department_id: string | null;
  department_name?: string;
  designation_id: string | null;
  designation_name?: string;
  employment_type: EmploymentType;
  is_teaching: boolean;
  joining_date: string;
  status: EmployeeStatus;
  user_id: string | null;
  photo_file_id: string | null;
  created_at: string;
}

export interface Qualification {
  degree: string;
  institution?: string;
  year?: string;
}

export interface EmergencyContact {
  name?: string;
  phone?: string;
  relationship?: string;
}

export interface Employee extends EmployeeSummary {
  gender: Gender | null;
  dob: string | null;
  national_id: string | null;
  address: { line1?: string; city?: string } | null;
  exit_date: string | null;
  qualifications: Qualification[] | null;
  emergency_contact: EmergencyContact | null;
  /** The school's custom fields (D093), keyed by field key. */
  custom_fields?: Record<string, unknown> | null;
  /** Reporting manager (an employee), used by "reporting manager" approval steps (H1). */
  reports_to_id?: string | null;
  reports_to_name?: string;
  updated_at: string;
}

/** POST body; PATCH sends a subset ("" clears a nullable field). */
export interface EmployeeInput {
  branch_id?: string;
  employee_code?: string;
  first_name?: string;
  last_name?: string;
  gender?: Gender | '';
  dob?: string;
  national_id?: string;
  phone?: string;
  email?: string;
  address?: { line1?: string; city?: string };
  department_id?: string;
  designation_id?: string;
  employment_type?: EmploymentType;
  is_teaching?: boolean;
  joining_date?: string;
  qualifications?: Qualification[];
  emergency_contact?: EmergencyContact;
  custom_fields?: Record<string, unknown>;
  /** "" clears it on update. */
  reports_to_id?: string;
}

export interface StaffFilters {
  q: string;
  department_id: string;
  designation_id: string;
  status: EmployeeStatus | '';
  /** '' = everyone, 'true' | 'false'. */
  is_teaching: '' | 'true' | 'false';
}

export interface TeacherAssignment {
  id: string;
  academic_year_id: string;
  section_id: string;
  section_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  employee_id: string;
  employee_name: string;
}

export interface SectionRef {
  id: string;
  name: string;
  class_id: string;
  class_name?: string;
  class_teacher_id: string | null;
}

export const STAFF_ERRORS: Record<string, string> = {
  employee_code_taken: 'Another employee already uses this code.',
  user_already_linked: 'This login is already linked to another employee.',
  forbidden: "You don't have permission to do that.",
  self: "Someone can't report to themselves.",
  loop: 'That manager already reports to this person, directly or through others.',
};

/** "3 yrs 2 mos" since joining (as of `on`), or "Joins Mar 1" for future dates. */
export function tenure(joining: string, on: string): string {
  const [y1, m1, d1] = joining.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (joining > on) return 'not started yet';
  if (months < 1) return 'under a month';
  const years = Math.floor(months / 12);
  months %= 12;
  const parts = [];
  if (years) parts.push(`${years} yr${years > 1 ? 's' : ''}`);
  if (months) parts.push(`${months} mo${months > 1 ? 's' : ''}`);
  return parts.join(' ');
}

/** Assignments grouped by class + section for the profile's teaching tab. */
export function groupBySection(
  list: TeacherAssignment[],
): { key: string; label: string; subjects: string[] }[] {
  const m = new Map<string, { key: string; label: string; subjects: string[] }>();
  for (const a of list) {
    const key = a.section_id;
    const g = m.get(key) ?? { key, label: `${a.class_name} ${a.section_name}`, subjects: [] };
    g.subjects.push(a.subject_name);
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true }),
  );
}

/** Only the fields that changed, with blanks as "" so the backend clears them. */
export function employeePatch(before: Employee, after: EmployeeInput): EmployeeInput {
  const out: Record<string, unknown> = {};
  const was: Record<string, unknown> = {
    first_name: before.first_name,
    last_name: before.last_name,
    gender: before.gender ?? '',
    dob: before.dob ?? '',
    national_id: before.national_id ?? '',
    phone: before.phone ?? '',
    email: before.email ?? '',
    department_id: before.department_id ?? '',
    designation_id: before.designation_id ?? '',
    employment_type: before.employment_type,
    is_teaching: before.is_teaching,
    joining_date: before.joining_date,
    reports_to_id: before.reports_to_id ?? '',
  };
  for (const [k, v] of Object.entries(after)) {
    if (k === 'address' || k === 'qualifications' || k === 'emergency_contact') continue;
    if (v !== undefined && v !== was[k]) out[k] = v;
  }
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
  if (after.address && !same(after.address, before.address)) out['address'] = after.address;
  if (after.emergency_contact && !same(after.emergency_contact, before.emergency_contact))
    out['emergency_contact'] = after.emergency_contact;
  if (
    after.qualifications &&
    JSON.stringify(after.qualifications) !== JSON.stringify(before.qualifications ?? [])
  )
    out['qualifications'] = after.qualifications;
  return out as EmployeeInput;
}

// ── HR records (backend 3.2, D048) ──

export interface Contract {
  id: string;
  type: EmploymentType;
  start_date: string;
  end_date: string | null;
  /** Monthly gross reference in minor units; null when you can't see pay. */
  salary_minor: number | null;
  terms: string | null;
  file_id: string | null;
  file_name?: string;
  is_current: boolean;
  created_at: string;
}

export interface ContractInput {
  type: EmploymentType;
  start_date: string;
  end_date?: string;
  salary_minor?: number;
  terms?: string;
  file_id?: string;
}

export type EmployeeDocumentType =
  | 'national_id'
  | 'cv'
  | 'degree'
  | 'experience_letter'
  | 'appointment_letter'
  | 'contract'
  | 'medical'
  | 'police_verification'
  | 'photo'
  | 'other';

export const EMPLOYEE_DOCUMENT_LABEL: Record<EmployeeDocumentType, string> = {
  national_id: 'CNIC / national ID',
  cv: 'CV / résumé',
  degree: 'Degree or transcript',
  experience_letter: 'Experience letter',
  appointment_letter: 'Appointment letter',
  contract: 'Signed contract',
  medical: 'Medical certificate',
  police_verification: 'Police verification',
  photo: 'Photograph',
  other: 'Other',
};

export const EMPLOYEE_DOCUMENT_TYPES = (
  Object.keys(EMPLOYEE_DOCUMENT_LABEL) as EmployeeDocumentType[]
).map((value) => ({ value, label: EMPLOYEE_DOCUMENT_LABEL[value] }));

export interface EmployeeDocument {
  id: string;
  type: EmployeeDocumentType;
  file_id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  verified_by: string | null;
  verified_by_name?: string;
  verified_at: string | null;
  created_at: string;
}

export type ExitKind =
  'resignation' | 'termination' | 'retirement' | 'contract_end' | 'death' | 'other';

export const EXIT_KIND_LABEL: Record<ExitKind, string> = {
  resignation: 'Resignation',
  termination: 'Termination',
  retirement: 'Retirement',
  contract_end: 'Contract ended',
  death: 'Death',
  other: 'Other',
};

export type SettlementStatus = 'pending' | 'settled' | 'waived';

export const SETTLEMENT_STATUS: Record<
  SettlementStatus,
  { label: string; tone: 'warning' | 'success' | 'neutral' }
> = {
  pending: { label: 'Settlement pending', tone: 'warning' },
  settled: { label: 'Settled', tone: 'success' },
  waived: { label: 'Waived', tone: 'neutral' },
};

export interface EmployeeExit {
  kind: ExitKind;
  notice_date: string | null;
  last_working_day: string;
  reason: string | null;
  settlement_status: SettlementStatus;
  settlement_note: string | null;
  settled_by_name?: string;
  settled_at: string | null;
  recorded_by_name?: string;
  created_at: string;
  leave_cancelled?: number;
}

export interface ExitInput {
  kind: ExitKind;
  notice_date?: string;
  last_working_day: string;
  reason?: string;
}

/** Friendly messages for HR records problem codes. */
export const HR_RECORD_ERRORS: Record<string, string> = {
  contract_overlap: 'This contract overlaps another one. Adjust the dates.',
  already_exited: 'An exit is already recorded for this person.',
  exit_settled: 'The final settlement is done, so the exit can’t be undone.',
  exit_recorded: 'This person has a recorded exit. Undo the exit on the Exit tab instead.',
  not_ready: 'Upload the file first; a file can be attached once.',
};

/** A role a staff login can be given (from Users & roles). */
export interface StaffRole {
  id: string;
  name: string;
  code: string;
}
