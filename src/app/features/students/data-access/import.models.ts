/** Student CSV import (backend 1.10): POST /students/imports → poll → commit → poll. */

export type ImportStatus =
  'uploaded' | 'validating' | 'validated' | 'committing' | 'done' | 'failed';

export interface ImportRowError {
  /** CSV line number (header = 1). */
  row: number;
  field?: string;
  code: string;
  message: string;
}

export interface StudentImport {
  id: string;
  entity: string;
  branch_id: string | null;
  academic_year_id: string | null;
  file_name: string | null;
  status: ImportStatus;
  total_rows: number;
  error_rows: number;
  committed_rows: number;
  /** CSV header → field. */
  mapping: Record<string, string>;
  ignored_columns: string[];
  errors: ImportRowError[];
  /** First rows keyed by field. */
  preview?: Record<string, string>[];
  failure: string | null;
  created_by: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface ImportRequest {
  branch_id: string;
  academic_year_id?: string;
  file_name?: string;
  csv: string;
  mapping?: Record<string, string>;
}

export interface ImportField {
  id: string;
  label: string;
  group: 'Student' | 'Class' | 'Father' | 'Mother' | 'Guardian';
}

/** The columns the backend understands, in display order. */
export const IMPORT_FIELDS: ImportField[] = [
  { id: 'admission_no', label: 'Admission no.', group: 'Student' },
  { id: 'name', label: 'Full name', group: 'Student' },
  { id: 'first_name', label: 'First name', group: 'Student' },
  { id: 'last_name', label: 'Last name', group: 'Student' },
  { id: 'dob', label: 'Date of birth', group: 'Student' },
  { id: 'gender', label: 'Gender', group: 'Student' },
  { id: 'blood_group', label: 'Blood group', group: 'Student' },
  { id: 'national_id', label: 'B-Form / ID', group: 'Student' },
  { id: 'religion', label: 'Religion', group: 'Student' },
  { id: 'nationality', label: 'Nationality', group: 'Student' },
  { id: 'admission_date', label: 'Admission date', group: 'Student' },
  { id: 'category', label: 'Category', group: 'Student' },
  { id: 'previous_school', label: 'Previous school', group: 'Student' },
  { id: 'medical_notes', label: 'Medical notes', group: 'Student' },
  { id: 'address', label: 'Address', group: 'Student' },
  { id: 'class', label: 'Class', group: 'Class' },
  { id: 'section', label: 'Section', group: 'Class' },
  { id: 'roll_no', label: 'Roll no.', group: 'Class' },
  { id: 'father_name', label: 'Father name', group: 'Father' },
  { id: 'father_phone', label: 'Father phone', group: 'Father' },
  { id: 'father_email', label: 'Father email', group: 'Father' },
  { id: 'mother_name', label: 'Mother name', group: 'Mother' },
  { id: 'mother_phone', label: 'Mother phone', group: 'Mother' },
  { id: 'mother_email', label: 'Mother email', group: 'Mother' },
  { id: 'guardian_name', label: 'Guardian name', group: 'Guardian' },
  { id: 'guardian_phone', label: 'Guardian phone', group: 'Guardian' },
  { id: 'guardian_email', label: 'Guardian email', group: 'Guardian' },
  { id: 'guardian_relationship', label: 'Guardian relationship', group: 'Guardian' },
];

export const FIELD_LABEL: Record<string, string> = Object.fromEntries(
  IMPORT_FIELDS.map((f) => [f.id, f.label]),
);

export const FIELD_GROUPS = ['Student', 'Class', 'Father', 'Mother', 'Guardian'] as const;

/** Same aliases as the backend (importcsv.go), so the mapping step shows what the server will do. */
const HEADER_ALIASES: Record<string, string> = {
  admission_number: 'admission_no',
  adm_no: 'admission_no',
  admission: 'admission_no',
  gr_no: 'admission_no',
  first: 'first_name',
  given_name: 'first_name',
  last: 'last_name',
  surname: 'last_name',
  family_name: 'last_name',
  student_name: 'name',
  full_name: 'name',
  date_of_birth: 'dob',
  birth_date: 'dob',
  birthdate: 'dob',
  sex: 'gender',
  blood: 'blood_group',
  cnic: 'national_id',
  b_form: 'national_id',
  class_name: 'class',
  grade: 'class',
  section_name: 'section',
  roll: 'roll_no',
  roll_number: 'roll_no',
  father: 'father_name',
  father_mobile: 'father_phone',
  mother: 'mother_name',
  mother_mobile: 'mother_phone',
  guardian: 'guardian_name',
  guardian_mobile: 'guardian_phone',
  relationship: 'guardian_relationship',
  previous_institution: 'previous_school',
};

export const MAX_IMPORT_ROWS = 2000;

export const IMPORT_ERRORS: Record<string, string> = {
  import_not_ready: "The import isn't ready to commit yet.",
  import_has_errors: 'Some rows have errors. Fix them, or import only the valid rows.',
  import_empty: 'There are no valid rows to import.',
  invalid_csv: "The file couldn't be read as CSV.",
};

export function normHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Header → field ('' = ignored), matching the backend: first column wins a field. */
export function autoMap(headers: string[]): Record<string, string> {
  const known = new Set(IMPORT_FIELDS.map((f) => f.id));
  const seen = new Set<string>();
  const out: Record<string, string> = {};
  for (const h of headers) {
    let f = normHeader(h);
    f = HEADER_ALIASES[f] ?? f;
    if (known.has(f) && !seen.has(f)) {
      out[h] = f;
      seen.add(f);
    } else out[h] = '';
  }
  return out;
}

/** Problems with a mapping that would make the upload fail, or null. */
export function checkMapping(mapping: Record<string, string>): string | null {
  const used = Object.values(mapping).filter(Boolean);
  const dup = used.find((f, i) => used.indexOf(f) !== i);
  if (dup) return `“${FIELD_LABEL[dup]}” is mapped to more than one column.`;
  const has = new Set(used);
  if (!has.has('first_name') && !has.has('name')) return 'Map a column to Full name or First name.';
  if (!has.has('dob')) return 'Map a column to Date of birth.';
  if (!has.has('gender')) return 'Map a column to Gender.';
  if ((has.has('section') || has.has('roll_no')) && !has.has('class'))
    return 'Section and roll no. need a Class column too.';
  return null;
}

export interface ParsedCsv {
  headers: string[];
  /** Data rows (blank lines skipped). */
  rows: string[][];
}

/** RFC 4180 CSV parser (quotes, escaped quotes, CRLF, BOM). Enough for headers + a preview. */
export function parseCsv(text: string): ParsedCsv {
  const src = text.replace(/^﻿/, '');
  const records: string[][] = [];
  let rec: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      rec.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      rec.push(field);
      records.push(rec);
      rec = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || rec.length) {
    rec.push(field);
    records.push(rec);
  }
  const [headers = [], ...rest] = records;
  return {
    headers: headers.map((h) => h.trim()),
    rows: rest.filter((r) => r.some((v) => v.trim() !== '')),
  };
}

/** The mapping to send: only columns whose field differs from what the server would pick itself. */
export function mappingOverrides(
  headers: string[],
  mapping: Record<string, string>,
): Record<string, string> | undefined {
  const auto = autoMap(headers);
  const out: Record<string, string> = {};
  for (const h of headers) if ((mapping[h] ?? '') !== auto[h]) out[h] = mapping[h] ?? '';
  return Object.keys(out).length ? out : undefined;
}

/** Row errors grouped by CSV line, in line order. */
export function errorsByRow(errors: ImportRowError[]): { row: number; errors: ImportRowError[] }[] {
  const m = new Map<number, ImportRowError[]>();
  for (const e of errors) m.set(e.row, [...(m.get(e.row) ?? []), e]);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([row, errs]) => ({ row, errors: errs }));
}

export const isBusy = (s: ImportStatus | undefined) => s === 'validating' || s === 'committing';

export const TEMPLATE_CSV = [
  'Admission No,Student Name,Date of Birth,Gender,Class,Section,Roll,Father Name,Father Phone,Mother Name,Mother Phone,Address',
  ',Ayesha Malik,14/03/2017,Female,Class 3,A,12,Imran Malik,0300-1112233,Sana Malik,0301-4445566,"House 5, Street 2, Lahore"',
  ',Bilal Ahmed,02/11/2016,Male,Class 4,B,,Ahmed Raza,0321-7778899,,,',
].join('\r\n');

export const IMPORT_STATUS: Record<
  ImportStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  uploaded: { label: 'Uploaded', tone: 'neutral' },
  validating: { label: 'Checking', tone: 'info' },
  validated: { label: 'Ready to import', tone: 'warning' },
  committing: { label: 'Importing', tone: 'info' },
  done: { label: 'Imported', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};
