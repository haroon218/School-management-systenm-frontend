import type { BadgeTone } from '../../../shared/ui';

export type DocType = 'bonafide' | 'character' | 'leaving' | 'custom';
export type PageSize = 'A4' | 'A5' | 'Letter';
export type Orientation = 'portrait' | 'landscape';

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface Variable {
  key: string;
  label: string;
  sample: string;
}

export interface DocTemplate {
  id: string;
  type: DocType;
  name: string;
  title: string;
  body: string;
  signatory: string;
  page_size: PageSize;
  orientation: Orientation;
  is_active: boolean;
  custom_fields: string[];
  updated_at: string;
}

export interface TemplateInput {
  type: DocType;
  name: string;
  title: string;
  body: string;
  signatory: string;
  page_size: PageSize;
  orientation: Orientation;
  is_active: boolean;
}

export interface PreviewInput {
  template_id?: string;
  template?: TemplateInput;
  branch_id: string;
  student_id?: string | null;
  custom?: Record<string, string>;
}

export interface IssueInput {
  template_id: string;
  branch_id: string;
  student_ids: string[];
  custom: Record<string, string>;
  issue_date?: string | null;
}

export interface Issued {
  id: string;
  branch_id: string;
  template_id: string | null;
  type: DocType;
  title: string;
  serial_no: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  verification_code: string;
  issued_at: string;
  issued_by_name: string;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export interface IssuedDetail extends Issued {
  verify_url: string;
  values: Record<string, string>;
  html: string;
}

export interface IssuedFilter {
  branch_id: string;
  type?: DocType | '';
  state?: 'active' | 'revoked' | '';
  student_id?: string;
  q?: string;
  cursor?: string;
}

export interface Verification {
  school_name: string;
  branch_name: string;
  status: 'valid' | 'revoked';
  type: DocType;
  title: string;
  serial_no: string;
  student_name: string;
  issued_at: string;
  revoked_at: string | null;
}

/** A student to issue to (from the students list). */
export interface StudentPick {
  id: string;
  full_name: string;
  admission_no: string;
  class_name: string;
  section_name: string;
}

export const TYPE_LABEL: Record<DocType, string> = {
  bonafide: 'Bonafide',
  character: 'Character',
  leaving: 'School leaving',
  custom: 'Custom',
};
export const TYPE_TONE: Record<DocType, BadgeTone> = {
  bonafide: 'info',
  character: 'success',
  leaving: 'warning',
  custom: 'neutral',
};

export const DOC_ERRORS: Record<string, string> = {
  template_name_taken: 'Another template already has this name.',
  template_inactive: 'This template is switched off; turn it on to issue from it.',
  already_revoked: 'This certificate is already revoked.',
  branch_scope: 'You can only work with certificates of your own branches.',
  pdf_unavailable: 'PDF downloads aren’t set up on this server — use Print instead.',
};

/** The built-in placeholders (the server's list is the source of truth; this is the offline copy). */
export const VARIABLES: Variable[] = [
  { key: 'school.name', label: 'School name', sample: 'Greenfield Grammar School' },
  { key: 'school.affiliation', label: 'Affiliation', sample: 'Affiliated with the Federal Board' },
  { key: 'branch.name', label: 'Branch name', sample: 'Main Campus' },
  { key: 'branch.address', label: 'Branch address', sample: '12 Canal Road, Lahore' },
  { key: 'student.name', label: "Student's full name", sample: 'Ayesha Khan' },
  { key: 'student.first_name', label: 'First name', sample: 'Ayesha' },
  { key: 'student.last_name', label: 'Last name', sample: 'Khan' },
  { key: 'student.admission_no', label: 'Admission number', sample: 'ADM-00042' },
  { key: 'student.dob', label: 'Date of birth', sample: '14 March 2014' },
  { key: 'student.gender', label: 'Gender', sample: 'female' },
  { key: 'student.admission_date', label: 'Admission date', sample: '1 April 2019' },
  { key: 'student.roll_no', label: 'Roll number', sample: '12' },
  { key: 'student.left_on', label: 'Date the student left', sample: '31 March 2026' },
  { key: 'student.he_she', label: 'he / she', sample: 'she' },
  { key: 'student.He_She', label: 'He / She', sample: 'She' },
  { key: 'student.his_her', label: 'his / her', sample: 'her' },
  { key: 'student.His_Her', label: 'His / Her', sample: 'Her' },
  { key: 'student.him_her', label: 'him / her', sample: 'her' },
  { key: 'student.son_daughter', label: 'son / daughter', sample: 'daughter' },
  { key: 'guardian.name', label: "Father's or guardian's name", sample: 'Imran Khan' },
  { key: 'guardian.relation', label: "Guardian's relationship", sample: 'father' },
  { key: 'class.name', label: 'Class', sample: 'Class 6' },
  { key: 'section.name', label: 'Section', sample: 'A' },
  { key: 'year.name', label: 'Academic year', sample: '2026–27' },
  { key: 'certificate.date', label: 'Issue date', sample: '4 December 2026' },
  { key: 'certificate.serial_no', label: 'Serial number', sample: 'CRT-00001' },
];

const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;
const CUSTOM = /^custom\.[a-z][a-z0-9_]{0,39}$/;
const BUILTIN = new Set(VARIABLES.map((v) => v.key));

/** Placeholder keys used in text (first-use order) and the unknown or malformed ones. */
export function placeholders(text: string): { keys: string[]; bad: string[] } {
  const keys: string[] = [];
  const bad: string[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const k = m[1];
    const list = BUILTIN.has(k) || CUSTOM.test(k) ? keys : bad;
    if (!list.includes(k)) list.push(k);
  }
  const rest = text.replace(TOKEN, '');
  if (rest.includes('{{') || rest.includes('}}')) bad.push('{{');
  return { keys, bad };
}

/** The custom.<name> fields of a template, without the prefix. */
export function customFields(...texts: string[]): string[] {
  const out: string[] = [];
  for (const t of texts) {
    for (const k of placeholders(t).keys) {
      if (k.startsWith('custom.') && !out.includes(k.slice(7))) out.push(k.slice(7));
    }
  }
  return out;
}

/** "leaving_date" → "Leaving date". */
export function fieldLabel(name: string): string {
  const s = name.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function emptyTemplate(): TemplateInput {
  return {
    type: 'custom',
    name: '',
    title: '',
    body: '',
    signatory: 'Principal',
    page_size: 'A4',
    orientation: 'portrait',
    is_active: true,
  };
}

/** Problems with a template, the same rules the server applies. */
export function templateErrors(t: TemplateInput): string[] {
  const out: string[] = [];
  if (!t.name.trim()) out.push('Give the template a name.');
  else if (t.name.trim().length > 120) out.push('Keep the name under 120 characters.');
  if (!t.title.trim()) out.push('Give the certificate a heading.');
  else if (t.title.trim().length > 200) out.push('Keep the heading under 200 characters.');
  if (!t.body.trim()) out.push('Write the certificate text.');
  else if (t.body.length > 10000) out.push('Keep the text under 10,000 characters.');
  if (t.signatory.trim().length > 80) out.push('Keep the signatory under 80 characters.');
  for (const [where, text] of [
    ['heading', t.title],
    ['text', t.body],
  ] as const) {
    const { bad } = placeholders(text);
    if (bad.length) {
      out.push(
        bad[0] === '{{'
          ? `A placeholder in the ${where} isn't closed; write it as {{student.name}}.`
          : `Unknown placeholder {{${bad[0]}}} in the ${where}; pick one from the list or use {{custom.your_field}}.`,
      );
    }
  }
  return out;
}

/** Problems with the values of the custom fields at issue time. */
export function customErrors(fields: string[], values: Record<string, string>): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const v = (values[f] ?? '').trim();
    if (!v) out.push(`Fill in ${fieldLabel(f).toLowerCase()}.`);
    else if (v.length > 500) out.push(`${fieldLabel(f)}: keep it under 500 characters.`);
  }
  return out;
}

/** The link a certificate's QR points at, on this app's origin. */
export function verifyPath(slug: string, code: string): string {
  return `/verify/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`;
}

/** Prints an HTML document through a hidden iframe (works without the PDF service). */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}
