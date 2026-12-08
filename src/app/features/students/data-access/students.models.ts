import type { DocumentType } from '../../../core/files/document-types';
/** M04 Students & guardians. */

export type StudentStatus = 'active' | 'alumni' | 'left' | 'transferred' | 'suspended';
export type Gender = 'male' | 'female' | 'other';
export type Relationship =
  'father' | 'mother' | 'guardian' | 'grandparent' | 'sibling' | 'uncle' | 'aunt' | 'other';

export const STATUS_LABEL: Record<StudentStatus, string> = {
  active: 'Active',
  alumni: 'Alumni',
  left: 'Left',
  transferred: 'Transferred',
  suspended: 'Suspended',
};

export const RELATIONSHIPS: { value: Relationship; label: string }[] = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'grandparent', label: 'Grandparent' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'uncle', label: 'Uncle' },
  { value: 'aunt', label: 'Aunt' },
  { value: 'other', label: 'Other' },
];

export const RELATIONSHIP_LABEL = Object.fromEntries(
  RELATIONSHIPS.map((r) => [r.value, r.label]),
) as Record<Relationship, string>;

export const GENDERS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export interface EnrollmentRef {
  id: string;
  academic_year_id: string;
  class_id: string;
  class_name: string;
  section_id: string | null;
  section_name?: string;
  roll_no: string | null;
  status: string;
}

export interface StudentSummary {
  id: string;
  branch_id: string;
  admission_no: string;
  full_name: string;
  first_name: string;
  last_name: string;
  gender: Gender;
  dob: string | null;
  status: StudentStatus;
  photo_file_id: string | null;
  enrollment: EnrollmentRef | null;
  custom_fields?: Record<string, unknown> | null;
  created_at: string;
}

export interface GuardianLink {
  guardian_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  user_id: string | null;
  relationship: Relationship;
  is_primary_contact: boolean;
  is_fee_payer: boolean;
  can_pickup: boolean;
  lives_with: boolean;
  /** Parent-portal access: '' none, invited, active or suspended. */
  portal_status?: PortalStatus;
}

export type PortalStatus = '' | 'invited' | 'active' | 'suspended';

export interface Enrollment {
  id: string;
  academic_year_id: string;
  academic_year_name: string;
  class_id: string;
  class_name: string;
  section_id: string | null;
  section_name?: string;
  roll_no: string | null;
  status: string;
  enrolled_on: string | null;
  left_on: string | null;
  leave_reason: string | null;
}

export interface Sibling {
  id: string;
  admission_no: string;
  full_name: string;
  branch_id: string;
  status: StudentStatus;
}

export interface Address {
  line1?: string;
  city?: string;
}

export interface Student {
  id: string;
  branch_id: string;
  admission_no: string;
  first_name: string;
  last_name: string;
  full_name: string;
  dob: string | null;
  gender: Gender;
  blood_group: string | null;
  national_id: string | null;
  religion: string | null;
  nationality: string | null;
  photo_file_id: string | null;
  address: Address | null;
  previous_school: string | null;
  medical_notes: string | null;
  admission_date: string | null;
  category: string | null;
  house_id: string | null;
  status: StudentStatus;
  guardians: GuardianLink[];
  enrollments: Enrollment[];
  siblings: Sibling[];
  /** The school's custom fields (D093), keyed by field key. */
  custom_fields?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface GuardianSummary {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  user_id: string | null;
  student_count: number;
}

export interface GuardianFields {
  full_name: string;
  phone: string;
  alt_phone?: string | null;
  email?: string | null;
  occupation?: string | null;
  custom_fields?: Record<string, unknown>;
}

export interface LinkFlags {
  relationship: Relationship;
  is_primary_contact: boolean;
  is_fee_payer: boolean;
  can_pickup: boolean;
  lives_with: boolean;
}

export interface StudentProfileInput {
  first_name: string;
  last_name: string;
  dob: string;
  gender: Gender;
  blood_group: string | null;
  national_id: string | null;
  religion: string | null;
  address: Address;
  previous_school: string | null;
  medical_notes: string | null;
  admission_date: string | null;
  category: string | null;
  custom_fields?: Record<string, unknown>;
}

export interface StudentCreateRequest extends Partial<StudentProfileInput> {
  branch_id: string;
  admission_no?: string;
  enrollment?: {
    academic_year_id: string;
    class_id: string;
    section_id?: string;
    roll_no?: string;
    enrolled_on?: string;
  };
  guardians: ({ guardian_id?: string; guardian?: GuardianFields } & LinkFlags)[];
}

export interface StudentFilters {
  q: string;
  class_id: string;
  section_id: string;
  status: StudentStatus | '';
}

export interface ClassOption {
  id: string;
  name: string;
  sort: number;
}

export interface SectionOption {
  id: string;
  class_id: string;
  name: string;
  capacity: number | null;
}

/** A guardian being added in the admission wizard: an existing record or a new one. */
export type GuardianDraft = LinkFlags &
  ({ kind: 'existing'; guardian: GuardianSummary } | { kind: 'new'; fields: GuardianFields });

/** One of a student's documents (`GET /students/{id}/documents`, backend D045). */
export interface StudentDocument {
  id: string;
  type: DocumentType;
  file_id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  verified_by: string | null;
  verified_by_name?: string;
  verified_at: string | null;
  created_at: string;
}

export const STUDENT_ERRORS: Record<string, string> = {
  not_ready: 'The file didn’t finish uploading. Try again.',
  upload_missing: 'The file didn’t reach storage. Try again.',
  storage_unavailable: 'File storage isn’t set up on this server.',
  guardian_email_required:
    "Add the guardian's email address first; the portal invite is sent there.",
  account_linked_elsewhere: 'That email already belongs to another guardian’s portal account.',
  admission_no_taken: 'Another student already has this admission number.',
  roll_no_taken: 'Another student in this section already has this roll number.',
  section_full: 'That section is full. Pick another section or raise its capacity.',
  already_enrolled: 'The student is already enrolled in this academic year.',
  year_closed: 'This academic year is closed.',
  enrollment_closed: 'Only active enrollments can be changed.',
  student_inactive: 'Only active students can be enrolled.',
  primary_contact_required: 'Mark another guardian as the primary contact first.',
  branch_scope: 'You can only manage students of your own branches.',
};

/** Whole years between dob and `on` (both YYYY-MM-DD). */
export function ageOn(dob: string | null, on: string): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const [ty, tm, td] = on.split('-').map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age--;
  return age >= 0 ? age : null;
}

export function guardianName(g: GuardianDraft): string {
  return g.kind === 'existing' ? g.guardian.full_name : g.fields.full_name;
}

/** Wizard guardian rules (mirrors the backend + one product rule: at least one guardian). */
export function checkGuardians(list: GuardianDraft[]): string | null {
  if (!list.length) return 'Add at least one parent or guardian.';
  const primaries = list.filter((g) => g.is_primary_contact).length;
  if (primaries !== 1) return 'Mark exactly one guardian as the primary contact.';
  const ids = list.flatMap((g) => (g.kind === 'existing' ? [g.guardian.id] : []));
  if (new Set(ids).size !== ids.length) return 'A guardian is listed twice.';
  const phones = list.map((g) =>
    (g.kind === 'existing' ? g.guardian.phone : g.fields.phone).replace(/\D/g, ''),
  );
  if (new Set(phones).size !== phones.length) return 'Two guardians share a phone number.';
  if (list.length > 6) return 'At most 6 guardians.';
  return null;
}

/** Normalises a new guardian's optional fields (blank → omitted). */
function cleanFields(f: GuardianFields): GuardianFields {
  const out: GuardianFields = { full_name: f.full_name.trim(), phone: f.phone.trim() };
  for (const k of ['alt_phone', 'email', 'occupation'] as const) {
    const v = f[k]?.trim();
    if (v) out[k] = v;
  }
  if (f.custom_fields) out.custom_fields = f.custom_fields;
  return out;
}

/** The POST /students body from the wizard steps. Blank optional values are left out. */
export function toCreateRequest(
  branchId: string,
  profile: StudentProfileInput & { admission_no: string },
  guardians: GuardianDraft[],
  enrollment: {
    academic_year_id: string;
    class_id: string;
    section_id: string;
    roll_no: string;
  } | null,
): StudentCreateRequest {
  const opt = (v: string | null | undefined) => (v && v.trim() ? v.trim() : undefined);
  const address = Object.fromEntries(
    Object.entries(profile.address ?? {}).filter(([, v]) => v && String(v).trim()),
  );
  const req: StudentCreateRequest = {
    branch_id: branchId,
    first_name: profile.first_name.trim(),
    last_name: profile.last_name.trim(),
    dob: profile.dob,
    gender: profile.gender,
    guardians: guardians.map((g) => {
      const flags: LinkFlags = {
        relationship: g.relationship,
        is_primary_contact: g.is_primary_contact,
        is_fee_payer: g.is_fee_payer,
        can_pickup: g.can_pickup,
        lives_with: g.lives_with,
      };
      return g.kind === 'existing'
        ? { guardian_id: g.guardian.id, ...flags }
        : { guardian: cleanFields(g.fields), ...flags };
    }),
  };
  const optional = {
    admission_no: opt(profile.admission_no),
    blood_group: opt(profile.blood_group) ?? undefined,
    national_id: opt(profile.national_id),
    religion: opt(profile.religion),
    previous_school: opt(profile.previous_school),
    medical_notes: opt(profile.medical_notes),
    admission_date: opt(profile.admission_date),
    category: opt(profile.category),
  };
  for (const [k, v] of Object.entries(optional))
    if (v !== undefined) (req as unknown as Record<string, unknown>)[k] = v;
  if (Object.keys(address).length) req.address = address;
  if (enrollment?.class_id) {
    req.enrollment = {
      academic_year_id: enrollment.academic_year_id,
      class_id: enrollment.class_id,
    };
    if (enrollment.section_id) req.enrollment.section_id = enrollment.section_id;
    if (enrollment.roll_no.trim()) req.enrollment.roll_no = enrollment.roll_no.trim();
  }
  return req;
}

/** The current-year enrollment (active first, else most recent). */
export function currentEnrollment(s: Student, yearId: string | null): Enrollment | null {
  return (
    s.enrollments.find((e) => e.academic_year_id === yearId) ??
    s.enrollments.find((e) => e.status === 'active') ??
    s.enrollments[0] ??
    null
  );
}

/** Allergy/condition summary from the health module (D065); shown as a banner on the profile. */
export interface HealthAlert {
  has_alert: boolean;
  allergies: string[];
  conditions: string[];
  medications: string;
}

/** An achievement on the profile (D069; recorded under Achievements). */
export interface StudentAchievement {
  id: string;
  title: string;
  category: string;
  level: string;
  position: string;
  achieved_on: string;
  year_name: string;
  event_title: string;
  show_on_report: boolean;
}

export const ACHIEVEMENT_LEVEL_LABEL: Record<string, string> = {
  school: 'School',
  inter_school: 'Inter-school',
  district: 'District',
  provincial: 'Provincial',
  national: 'National',
  international: 'International',
};
