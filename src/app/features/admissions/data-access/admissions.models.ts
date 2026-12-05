import type { DocumentType } from '../../../core/files/document-types';
import type { BadgeTone } from '../../../shared/ui';

/** Admissions (M05): enquiry pipeline, applications, tests, decisions, enrolment and the online form. */

export type EnquiryStatus = 'new' | 'contacted' | 'visited' | 'applied' | 'lost';
export type EnquirySource =
  'walk_in' | 'phone' | 'website' | 'referral' | 'social' | 'ad' | 'other';
export type FollowupMode = 'call' | 'visit' | 'sms' | 'email' | 'whatsapp' | 'other';
export type ApplicationStatus =
  | 'submitted'
  | 'test_scheduled'
  | 'accepted'
  | 'waitlisted'
  | 'rejected'
  | 'enrolled'
  | 'withdrawn';
export type Gender = 'male' | 'female' | 'other';
export type Relationship =
  'father' | 'mother' | 'guardian' | 'grandparent' | 'sibling' | 'uncle' | 'aunt' | 'other';
export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface Named {
  id: string;
  name: string;
}

export interface Followup {
  id: string;
  at: string;
  mode: FollowupMode;
  note: string;
  by_name: string;
}

export interface EnquiryInput {
  branch_id?: string;
  academic_year_id?: string | null;
  class_id?: string | null;
  student_name: string;
  dob?: string | null;
  gender?: Gender | null;
  guardian_name: string;
  phone: string;
  email?: string | null;
  source: EnquirySource;
  assigned_to?: string | null;
  next_follow_up?: string | null;
  notes?: string | null;
}

export interface EnquirySummary {
  id: string;
  branch_id: string;
  class_id: string | null;
  class_name: string;
  student_name: string;
  guardian_name: string;
  phone: string;
  source: EnquirySource;
  status: EnquiryStatus;
  assigned_to: string | null;
  assigned_name: string;
  next_follow_up: string | null;
  last_contact_at: string | null;
  application_id: string | null;
  created_at: string;
}

export interface Enquiry extends EnquirySummary {
  branch_name: string;
  academic_year_id: string | null;
  dob: string | null;
  gender: Gender | null;
  email: string | null;
  lost_reason: string | null;
  notes: string | null;
  application_no: string;
  updated_at: string;
  followups: Followup[];
}

export interface EnquiryFilter {
  branch_id?: string;
  status?: EnquiryStatus | '';
  source?: EnquirySource | '';
  class_id?: string;
  assigned_to?: string;
  due?: boolean;
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface FollowupInput {
  mode: FollowupMode;
  note: string;
  next_follow_up?: string | null;
}

export interface ApplicationInput {
  branch_id?: string;
  academic_year_id?: string | null;
  enquiry_id?: string | null;
  fee_minor?: number | null;
  class_id: string;
  first_name: string;
  last_name: string;
  dob: string;
  gender: Gender | '';
  previous_school?: string | null;
  guardian_name: string;
  guardian_relationship: Relationship;
  guardian_phone: string;
  guardian_email?: string | null;
  address?: string | null;
  answers?: Record<string, string | number | boolean>;
  /** Uploaded files to attach on create (backend D045/D046). */
  documents?: { type: DocumentType; file_id: string }[];
}

/** A document attached to an application (`GET /admissions/applications/{id}/documents`). */
export interface AppDocument {
  id: string;
  type: DocumentType;
  file_id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  created_at: string;
}

/** Where the online form PUTs a document before applying. */
export interface PublicUpload {
  file_id: string;
  file_name: string;
  method: 'PUT';
  url: string;
  headers?: Record<string, string>;
  expires_at: string;
}

export interface ApplicationSummary {
  id: string;
  branch_id: string;
  academic_year_id: string;
  class_id: string;
  class_name: string;
  application_no: string;
  source: 'office' | 'online';
  first_name: string;
  last_name: string;
  dob: string;
  gender: Gender;
  guardian_name: string;
  guardian_phone: string;
  status: ApplicationStatus;
  test_at: string | null;
  test_score: number | null;
  test_max: number | null;
  fee_minor: number;
  fee_paid_at: string | null;
  student_id: string | null;
  created_at: string;
}

export interface Application extends ApplicationSummary {
  branch_name: string;
  year_name: string;
  enquiry_id: string | null;
  previous_school: string | null;
  guardian_relationship: Relationship;
  guardian_email: string | null;
  address: string | null;
  answers: Record<string, string | number | boolean>;
  test_venue: string | null;
  test_remarks: string | null;
  fee_reference: string | null;
  decision_note: string | null;
  decided_at: string | null;
  decided_by_name: string;
  offer_expires_on: string | null;
  admission_no: string;
  enrolled_at: string | null;
  updated_at: string;
}

export interface ApplicationFilter {
  branch_id?: string;
  academic_year_id?: string;
  class_id?: string;
  status?: ApplicationStatus | '';
  source?: 'office' | 'online' | '';
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface DecisionInput {
  status: 'accepted' | 'waitlisted' | 'rejected';
  note?: string | null;
  offer_expires_on?: string | null;
  override_capacity?: boolean;
}

export interface EnrolInput {
  section_id?: string | null;
  roll_no?: string | null;
  admission_date?: string | null;
}

export interface SectionSeat {
  id: string;
  name: string;
  capacity: number | null;
  enrolled: number;
}

export interface Seat {
  class_id: string;
  class_name: string;
  capacity: number | null;
  enrolled: number;
  accepted: number;
  pending: number;
  available: number | null;
}

export interface Summary {
  academic_year_id: string | null;
  enquiries: Record<EnquiryStatus, number>;
  follow_ups_due: number;
  applications: Record<ApplicationStatus, number>;
}

export interface Lookups {
  academic_year: Named | null;
  classes: Named[];
  staff: Named[];
  /** The online form's extra questions and fee, used for office entry too. */
  fields: FormField[];
  application_fee_minor: number;
}

export interface FormField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: string[];
}

export interface AdmissionForm {
  branch_id: string;
  branch_code: string;
  academic_year_id: string | null;
  is_open: boolean;
  class_ids: string[];
  intro: string;
  application_fee_minor: number;
  fields: FormField[];
  closes_on: string | null;
  updated_at: string | null;
}

export type FormInput = Omit<AdmissionForm, 'branch_id' | 'branch_code' | 'updated_at'>;

export interface PublicForm {
  school: { name: string; currency: string; brand_hue: number | null };
  branch: { name: string; code: string };
  academic_year: Named | null;
  open: boolean;
  closes_on: string | null;
  intro: string;
  application_fee_minor: number;
  classes: Named[];
  fields: FormField[];
}

export interface PublicReceipt {
  application_no: string;
  application_fee_minor: number;
  currency: string;
}

// ── Labels ──

export const ENQUIRY_STATUS: Record<EnquiryStatus, { label: string; tone: BadgeTone }> = {
  new: { label: 'New', tone: 'info' },
  contacted: { label: 'Contacted', tone: 'primary' },
  visited: { label: 'Visited', tone: 'warning' },
  applied: { label: 'Applied', tone: 'success' },
  lost: { label: 'Lost', tone: 'neutral' },
};
export const PIPELINE: EnquiryStatus[] = ['new', 'contacted', 'visited', 'applied', 'lost'];

export const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: 'Submitted', tone: 'info' },
  test_scheduled: { label: 'Test scheduled', tone: 'primary' },
  accepted: { label: 'Accepted', tone: 'success' },
  waitlisted: { label: 'Waitlisted', tone: 'warning' },
  rejected: { label: 'Rejected', tone: 'danger' },
  enrolled: { label: 'Enrolled', tone: 'success' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

export const SOURCE_LABEL: Record<EnquirySource, string> = {
  walk_in: 'Walk-in',
  phone: 'Phone call',
  website: 'Website',
  referral: 'Referral',
  social: 'Social media',
  ad: 'Advert',
  other: 'Other',
};

export const MODE_LABEL: Record<FollowupMode, string> = {
  call: 'Call',
  visit: 'Visit',
  sms: 'SMS',
  email: 'Email',
  whatsapp: 'WhatsApp',
  other: 'Other',
};

export const RELATIONSHIP_LABEL: Record<Relationship, string> = {
  father: 'Father',
  mother: 'Mother',
  guardian: 'Guardian',
  grandparent: 'Grandparent',
  sibling: 'Sibling',
  uncle: 'Uncle',
  aunt: 'Aunt',
  other: 'Other',
};

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short answer',
  textarea: 'Paragraph',
  number: 'Number',
  date: 'Date',
  select: 'Choice',
  checkbox: 'Tick box',
};

/** Problem `code` → friendly message. */
export const ADM_ERRORS: Record<string, string> = {
  enquiry_applied: 'This enquiry already has an application.',
  application_closed: 'This application is already decided, enrolled or withdrawn.',
  not_accepted: 'Only accepted applications can be enrolled.',
  academic_year_closed: 'That academic year is closed.',
  admissions_closed: 'Online applications are closed.',
  class_full: 'No seats are left in this class.',
  duplicate_application: 'This child already has an application for this year.',
  branch_scope: 'You can only work with admissions of your own branches.',
  section_full: 'That section is full.',
  not_ready: 'A document didn’t finish uploading. Upload it again.',
  upload_missing: 'The file didn’t reach storage. Upload it again.',
  too_many_documents: 'An application can have at most 20 documents.',
  storage_unavailable:
    'Document uploads aren’t available right now; bring the papers to the school.',
  sequence_missing:
    'No application numbering is set up. Add an “application” sequence in Settings.',
};

/** Statuses where the application can still be edited and decided. */
export const OPEN: ApplicationStatus[] = ['submitted', 'test_scheduled', 'waitlisted', 'accepted'];

// ── Helpers ──

export const applicantName = (a: Pick<ApplicationSummary, 'first_name' | 'last_name'>) =>
  [a.first_name, a.last_name].filter(Boolean).join(' ');

/** "72.5 / 100 (72.5%)" or "—". */
export function scoreText(score: number | null, max: number | null): string {
  if (score == null || !max) return '—';
  const pct = Math.round((score / max) * 1000) / 10;
  return `${score} / ${max} (${pct}%)`;
}

/** Age in whole years on `on` (ISO dates). */
export function ageOn(dob: string, on: string): number {
  const [y, m, d] = dob.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  return y2 - y - (m2 < m || (m2 === m && d2 < d) ? 1 : 0);
}

/** A follow-up is due when it's on or before today and the enquiry is still open. */
export const isDue = (e: Pick<EnquirySummary, 'next_follow_up' | 'status'>, today: string) =>
  !!e.next_follow_up &&
  e.next_follow_up <= today &&
  (e.status === 'new' || e.status === 'contacted' || e.status === 'visited');

/** Seats left (null = unlimited). */
export const seatsLeft = (s: Pick<Seat, 'capacity' | 'enrolled' | 'accepted'>) =>
  s.capacity == null ? null : Math.max(s.capacity - s.enrolled - s.accepted, 0);

/** Funnel stages from the summary: enquiries → applied → accepted (incl. enrolled) → enrolled. */
export function funnel(s: Summary): { label: string; value: number }[] {
  const enquiries = Object.values(s.enquiries).reduce((a, b) => a + b, 0);
  const apps = Object.values(s.applications).reduce((a, b) => a + b, 0);
  return [
    { label: 'Enquiries', value: enquiries },
    { label: 'Applications', value: apps },
    { label: 'Offers', value: s.applications.accepted + s.applications.enrolled },
    { label: 'Enrolled', value: s.applications.enrolled },
  ];
}

const PHONE = /^[+\d][\d\s-]{4,29}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function enquiryErrors(i: EnquiryInput): string[] {
  const out: string[] = [];
  if (!i.student_name.trim()) out.push("Enter the child's name.");
  if (!i.guardian_name.trim()) out.push("Enter the parent's or guardian's name.");
  if (!PHONE.test(i.phone.trim())) out.push('Enter a phone number.');
  if (i.email && !EMAIL.test(i.email.trim())) out.push('Enter a valid email address.');
  return out;
}

export function applicationErrors(i: ApplicationInput, today: string): string[] {
  const out: string[] = [];
  if (!i.class_id) out.push('Pick the class.');
  if (!i.first_name.trim()) out.push("Enter the child's first name.");
  if (!i.dob) out.push('Enter the date of birth.');
  else if (i.dob > today) out.push("The date of birth can't be in the future.");
  if (!i.gender) out.push('Pick the gender.');
  if (i.guardian_name.trim().length < 2) out.push("Enter the parent's or guardian's name.");
  if (!PHONE.test(i.guardian_phone.trim())) out.push("Enter the parent's phone number.");
  if (i.guardian_email && !EMAIL.test(i.guardian_email.trim()))
    out.push('Enter a valid email address.');
  return out;
}

/** Required answers missing / invalid for the online form (strict) or office entry. */
export function answerErrors(
  fields: FormField[],
  answers: Record<string, string | number | boolean | undefined>,
  strict: boolean,
): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const v = answers[f.key];
    const empty = v === undefined || v === '' || v === false || v === null;
    if (empty) {
      if (strict && f.required) out.push(`${f.label} is required.`);
      continue;
    }
    if (f.type === 'select' && !f.options?.includes(String(v)))
      out.push(`${f.label}: pick one of the options.`);
    if (f.type === 'number' && Number.isNaN(Number(v))) out.push(`${f.label}: enter a number.`);
  }
  return out;
}

const KEY = /^[a-z0-9_]{1,40}$/;

/** "Previous school name" → "previous_school_name". */
export const keyFor = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'question';

export function formErrors(f: FormInput): string[] {
  const out: string[] = [];
  if (f.is_open && !f.academic_year_id) out.push('Pick the academic year applications are for.');
  if (f.is_open && !f.class_ids.length)
    out.push('Pick at least one class that takes applications.');
  if (f.fields.length > 20) out.push('Use at most 20 extra questions.');
  const seen = new Set<string>();
  f.fields.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (!q.label.trim()) out.push(`${n}: give it a label.`);
    if (!KEY.test(q.key)) out.push(`${n}: the key uses lower-case letters, digits and _ only.`);
    else if (seen.has(q.key)) out.push(`${n}: another question already uses “${q.key}”.`);
    seen.add(q.key);
    if (q.type === 'select' && !(q.options ?? []).filter((o) => o.trim()).length)
      out.push(`${n}: add at least one option.`);
  });
  if (f.application_fee_minor < 0) out.push("The fee can't be negative.");
  return out;
}

/** Path of a branch's public form. */
export const applyPath = (slug: string, code: string) => `/apply/${slug}/${code.toLowerCase()}`;
