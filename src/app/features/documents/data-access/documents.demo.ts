import { HttpErrorResponse } from '@angular/common/http';
import {
  customErrors,
  customFields,
  type DocTemplate,
  type IssueInput,
  type Issued,
  type IssuedDetail,
  type IssuedFilter,
  type Page,
  type PreviewInput,
  type StudentPick,
  type TemplateInput,
  templateErrors,
  VARIABLES,
  type Verification,
  verifyPath,
} from './documents.models';
import { documentHtml, fillPlain, type PageHeader, renderPage } from './documents.render';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

export const DEMO_SLUG = 'greenfield';
const SCHOOL = 'Greenfield Grammar School';
const BRANCHES: Record<string, { name: string; contact: string }> = {
  'b-main': { name: 'Main Campus', contact: 'Main Campus · 12 Canal Road, Lahore · 042 3571 0000' },
  'b-north': { name: 'North Campus', contact: 'North Campus · 7 Mall Road, Lahore' },
};

interface DemoStudent extends StudentPick {
  branch_id: string;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female';
  dob: string;
  admitted: string;
  roll_no: string;
  guardian: string;
}

const S = (
  id: string,
  first: string,
  last: string,
  gender: 'male' | 'female',
  cls: string,
  sec: string,
  roll: string,
  dob: string,
  guardian: string,
  branch = 'b-main',
): DemoStudent => ({
  id,
  branch_id: branch,
  first_name: first,
  last_name: last,
  full_name: `${first} ${last}`,
  admission_no: `ADM-${id.slice(2).padStart(5, '0')}`,
  class_name: cls,
  section_name: sec,
  gender,
  dob,
  admitted: '1 April 2021',
  roll_no: roll,
  guardian,
});

const STUDENTS: DemoStudent[] = [
  S('s-101', 'Ayesha', 'Khan', 'female', 'Class 6', 'A', '4', '14 March 2014', 'Imran Khan'),
  S('s-102', 'Bilal', 'Ahmed', 'male', 'Class 6', 'A', '7', '2 June 2014', 'Tariq Ahmed'),
  S(
    's-103',
    'Hira',
    'Siddiqui',
    'female',
    'Class 6',
    'B',
    '3',
    '19 August 2013',
    'Kamran Siddiqui',
  ),
  S('s-104', 'Usman', 'Raza', 'male', 'Class 7', 'A', '11', '5 January 2013', 'Asif Raza'),
  S('s-105', 'Zainab', 'Malik', 'female', 'Class 8', 'A', '2', '27 October 2012', 'Adeel Malik'),
  S('s-106', 'Hamza', 'Qureshi', 'male', 'Class 9', 'B', '15', '9 May 2011', 'Imran Qureshi'),
  S('s-107', 'Mariam', 'Butt', 'female', 'Class 10', 'A', '1', '30 July 2010', 'Shahid Butt'),
  S('s-108', 'Ali', 'Hassan', 'male', 'Class 5', 'A', '8', '12 February 2015', 'Hassan Ali'),
  S(
    's-201',
    'Sara',
    'Iqbal',
    'female',
    'Class 6',
    'A',
    '5',
    '3 March 2014',
    'Javed Iqbal',
    'b-north',
  ),
];

const STARTERS: TemplateInput[] = [
  {
    type: 'bonafide',
    name: 'Bonafide certificate',
    title: 'Bonafide Certificate',
    signatory: 'Principal',
    page_size: 'A4',
    orientation: 'portrait',
    is_active: true,
    body:
      'This is to certify that {{student.name}}, {{student.son_daughter}} of {{guardian.name}}, admission number {{student.admission_no}}, ' +
      'is a bonafide student of {{school.name}}, {{branch.name}}, enrolled in {{class.name}} (section {{section.name}}) for the academic year {{year.name}}.' +
      '\n\n{{student.His_Her}} date of birth as per school records is {{student.dob}}.' +
      '\n\nThis certificate is issued on request for {{custom.purpose}}.',
  },
  {
    type: 'character',
    name: 'Character certificate',
    title: 'Character Certificate',
    signatory: 'Principal',
    page_size: 'A4',
    orientation: 'portrait',
    is_active: true,
    body:
      'This is to certify that {{student.name}}, {{student.son_daughter}} of {{guardian.name}}, has been a student of this school since ' +
      '{{student.admission_date}} under admission number {{student.admission_no}} and is presently in {{class.name}}.' +
      '\n\nDuring this period {{student.his_her}} conduct and character have been {{custom.conduct}}. We wish {{student.him_her}} every success in life.',
  },
  {
    type: 'leaving',
    name: 'School leaving certificate',
    title: 'School Leaving Certificate',
    signatory: 'Principal',
    page_size: 'A4',
    orientation: 'portrait',
    is_active: true,
    body:
      'This is to certify that {{student.name}}, {{student.son_daughter}} of {{guardian.name}}, born on {{student.dob}}, was admitted to this school on ' +
      '{{student.admission_date}} under admission number {{student.admission_no}}.' +
      '\n\n{{student.He_She}} left the school on {{custom.leaving_date}} while studying in {{class.name}}. Reason for leaving: {{custom.reason}}.' +
      '\n\nAll dues have been cleared. {{student.His_Her}} conduct during the stay was {{custom.conduct}}.',
  },
];

const longDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

interface Stored extends Issued {
  values: Record<string, string>;
  page: string;
}

/** In-memory certificates backend for demo mode. */
export class DocumentsDemoBackend {
  private templates: DocTemplate[] = [];
  private issued: Stored[] = [];
  private seq = 1;
  private serial = 1;
  private readonly now: Date;

  constructor(now = new Date()) {
    this.now = now;
    for (const t of STARTERS) this.saveTemplate(null, t);
    const [bona, character] = this.templates;
    this.issue(
      {
        template_id: bona.id,
        branch_id: 'b-main',
        student_ids: ['s-101', 's-104'],
        custom: { purpose: 'a passport application' },
      },
      6,
    );
    this.issue(
      {
        template_id: character.id,
        branch_id: 'b-main',
        student_ids: ['s-107'],
        custom: { conduct: 'excellent' },
      },
      2,
    );
    this.revoke(this.issued[0].id, 'Issued with the wrong spelling');
  }

  private id(prefix: string): string {
    return `${prefix}-${this.seq++}`;
  }

  variables() {
    return { items: VARIABLES };
  }

  listTemplates(all: boolean): DocTemplate[] {
    return this.templates
      .filter((t) => all || t.is_active)
      .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  }

  template(id: string): DocTemplate {
    const t = this.templates.find((x) => x.id === id);
    if (!t) throw fail(404, 'not_found', 'Template not found.');
    return t;
  }

  saveTemplate(id: string | null, input: TemplateInput): DocTemplate {
    const errs = templateErrors(input);
    if (errs.length) throw fail(422, 'validation_failed', errs[0]);
    const name = input.name.trim();
    if (this.templates.some((t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase())) {
      throw fail(409, 'template_name_taken', 'Another template already has this name.');
    }
    const t: DocTemplate = {
      ...(id ? this.template(id) : { id: this.id('tpl') }),
      ...input,
      name,
      title: input.title.trim(),
      body: input.body.trim(),
      signatory: input.signatory.trim() || 'Principal',
      custom_fields: customFields(input.title, input.body),
      updated_at: this.now.toISOString(),
    };
    this.templates = id ? this.templates.map((x) => (x.id === id ? t : x)) : [...this.templates, t];
    return t;
  }

  deleteTemplate(id: string): void {
    this.template(id);
    this.templates = this.templates.filter((t) => t.id !== id);
    this.issued = this.issued.map((d) => (d.template_id === id ? { ...d, template_id: null } : d));
  }

  installStarters(): DocTemplate[] {
    for (const s of STARTERS) {
      if (!this.templates.some((t) => t.name.toLowerCase() === s.name.toLowerCase())) {
        this.saveTemplate(null, s);
      }
    }
    return this.listTemplates(true);
  }

  students(branchId: string, q: string): StudentPick[] {
    const needle = q.trim().toLowerCase();
    return STUDENTS.filter(
      (s) =>
        s.branch_id === branchId &&
        (!needle ||
          s.full_name.toLowerCase().includes(needle) ||
          s.admission_no.toLowerCase().includes(needle) ||
          s.class_name.toLowerCase() === needle),
    ).map(({ id, full_name, admission_no, class_name, section_name }) => ({
      id,
      full_name,
      admission_no,
      class_name,
      section_name,
    }));
  }

  private vars(s: DemoStudent): Record<string, string> {
    const f = s.gender === 'female';
    return {
      'school.name': SCHOOL,
      'school.affiliation': '',
      'branch.name': BRANCHES[s.branch_id].name,
      'branch.address': '',
      'student.name': s.full_name,
      'student.first_name': s.first_name,
      'student.last_name': s.last_name,
      'student.admission_no': s.admission_no,
      'student.dob': s.dob,
      'student.gender': s.gender,
      'student.admission_date': s.admitted,
      'student.roll_no': s.roll_no,
      'student.left_on': '',
      'student.he_she': f ? 'she' : 'he',
      'student.He_She': f ? 'She' : 'He',
      'student.his_her': f ? 'her' : 'his',
      'student.His_Her': f ? 'Her' : 'His',
      'student.him_her': f ? 'her' : 'him',
      'student.son_daughter': f ? 'daughter' : 'son',
      'guardian.name': s.guardian,
      'guardian.relation': 'father',
      'class.name': s.class_name,
      'section.name': s.section_name,
      'year.name': '2026–27',
    };
  }

  private header(branchId: string): PageHeader {
    return { school: SCHOOL, contact: BRANCHES[branchId]?.contact ?? '' };
  }

  private url(code: string): string {
    return `${globalThis.location?.origin ?? ''}${verifyPath(DEMO_SLUG, code)}`;
  }

  preview(input: PreviewInput): { html: string } {
    const t = input.template ?? (input.template_id ? this.template(input.template_id) : null);
    if (!t) throw fail(422, 'validation_failed', 'Pick a template.');
    let vars: Record<string, string> = Object.fromEntries(VARIABLES.map((v) => [v.key, v.sample]));
    vars['school.name'] = SCHOOL;
    vars['branch.name'] = BRANCHES[input.branch_id]?.name ?? '';
    const st = STUDENTS.find((s) => s.id === input.student_id);
    if (st) vars = { ...vars, ...this.vars(st), 'certificate.serial_no': 'CRT-PREVIEW' };
    vars['certificate.date'] = longDate(this.now);
    for (const f of customFields(t.title, t.body)) {
      vars[`custom.${f}`] = input.custom?.[f]?.trim() || `[${f.replace(/_/g, ' ')}]`;
    }
    return {
      html: documentHtml([
        renderPage(t, this.header(input.branch_id), vars, this.url('PREVIEW'), 'PREVIEW'),
      ]),
    };
  }

  issue(input: IssueInput, daysAgo = 0): { items: Issued[] } {
    const ids = [...new Set(input.student_ids)];
    if (!ids.length || ids.length > 200) {
      throw fail(422, 'validation_failed', 'Pick between 1 and 200 students.');
    }
    const t = this.template(input.template_id);
    if (!t.is_active) throw fail(409, 'template_inactive', 'This template is switched off.');
    const errs = customErrors(t.custom_fields, input.custom);
    if (errs.length) throw fail(422, 'validation_failed', errs[0]);
    const students = ids.map((id) => STUDENTS.find((s) => s.id === id));
    if (students.some((s) => !s || s.branch_id !== input.branch_id)) {
      throw fail(422, 'validation_failed', 'Pick students of this branch.');
    }
    const at = new Date(this.now.getTime() - daysAgo * 86_400_000);
    const date = input.issue_date ? new Date(`${input.issue_date}T00:00:00`) : at;
    const out: Issued[] = [];
    for (const s of students as DemoStudent[]) {
      const serial = `CRT-${String(this.serial++).padStart(5, '0')}`;
      const code = this.code();
      const vars: Record<string, string> = {
        ...this.vars(s),
        'certificate.date': longDate(date),
        'certificate.serial_no': serial,
      };
      for (const f of t.custom_fields) vars[`custom.${f}`] = input.custom[f].trim();
      const d: Stored = {
        id: this.id('doc'),
        branch_id: input.branch_id,
        template_id: t.id,
        type: t.type,
        title: fillPlain(t.title, vars),
        serial_no: serial,
        student_id: s.id,
        student_name: s.full_name,
        admission_no: s.admission_no,
        verification_code: code,
        issued_at: at.toISOString(),
        issued_by_name: 'Sana Malik',
        revoked_at: null,
        revoke_reason: null,
        values: vars,
        page: renderPage(t, this.header(input.branch_id), vars, this.url(code), code),
      };
      this.issued.unshift(d);
      out.push(this.summary(d));
    }
    return { items: out };
  }

  private code(): string {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    // Deterministic per serial (stable across demo reloads), so a printed demo QR keeps verifying.
    let x = (this.serial * 2_654_435_761) >>> 0;
    let c = '';
    for (let i = 0; i < 10; i++) {
      x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
      c += abc[(x >>> 16) % abc.length];
    }
    return c;
  }

  private summary(d: Stored): Issued {
    const { values: _v, page: _p, ...rest } = d;
    return rest;
  }

  list(f: IssuedFilter): Page<Issued> {
    const q = f.q?.trim().toLowerCase();
    const items = this.issued
      .filter(
        (d) =>
          d.branch_id === f.branch_id &&
          (!f.type || d.type === f.type) &&
          (!f.student_id || d.student_id === f.student_id) &&
          (!f.state || (f.state === 'revoked') === !!d.revoked_at) &&
          (!q ||
            d.student_name.toLowerCase().includes(q) ||
            d.serial_no.toLowerCase().includes(q) ||
            d.admission_no.toLowerCase().includes(q)),
      )
      .map((d) => this.summary(d));
    return { items, next_cursor: null };
  }

  private stored(id: string): Stored {
    const d = this.issued.find((x) => x.id === id);
    if (!d) throw fail(404, 'not_found', 'Certificate not found.');
    return d;
  }

  get(id: string): IssuedDetail {
    const d = this.stored(id);
    return {
      ...this.summary(d),
      verify_url: this.url(d.verification_code),
      values: d.values,
      html: documentHtml([d.page], [!!d.revoked_at]),
    };
  }

  revoke(id: string, reason: string): Issued {
    const d = this.stored(id);
    if (d.revoked_at) throw fail(409, 'already_revoked', 'This certificate is already revoked.');
    if (!reason.trim()) throw fail(422, 'validation_failed', 'Say why the certificate is revoked.');
    d.revoked_at = this.now.toISOString();
    d.revoke_reason = reason.trim();
    return this.summary(d);
  }

  /** The printable document for several certificates (demo stand-in for the bulk PDF). */
  bulkHtml(ids: string[]): string {
    const docs = ids.map((id) => this.stored(id));
    return documentHtml(
      docs.map((d) => d.page),
      docs.map((d) => !!d.revoked_at),
    );
  }

  verify(slug: string, code: string): Verification {
    const d = this.issued.find((x) => x.verification_code === code.trim().toUpperCase());
    if (slug !== DEMO_SLUG || !d) throw fail(404, 'not_found', 'Certificate not found.');
    return {
      school_name: SCHOOL,
      branch_name: BRANCHES[d.branch_id].name,
      status: d.revoked_at ? 'revoked' : 'valid',
      type: d.type,
      title: d.title,
      serial_no: d.serial_no,
      student_name: d.student_name,
      issued_at: d.issued_at,
      revoked_at: d.revoked_at,
    };
  }
}
