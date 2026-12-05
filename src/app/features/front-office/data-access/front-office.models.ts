import { toProblem } from '../../../core/http/api.models';

export type VisitPurpose =
  'meeting' | 'parent' | 'admission' | 'delivery' | 'vendor' | 'interview' | 'official' | 'other';
export type Direction = 'in' | 'out';
export type PostKind = 'letter' | 'parcel' | 'document' | 'cheque' | 'other';
export type CallPurpose = 'enquiry' | 'parent' | 'complaint' | 'vendor' | 'official' | 'other';

export const VISIT_PURPOSES: [VisitPurpose, string][] = [
  ['meeting', 'Meeting'],
  ['parent', 'Parent visit'],
  ['admission', 'Admission enquiry'],
  ['delivery', 'Delivery'],
  ['vendor', 'Vendor'],
  ['interview', 'Interview'],
  ['official', 'Official'],
  ['other', 'Other'],
];
export const POST_KINDS: [PostKind, string][] = [
  ['letter', 'Letter'],
  ['parcel', 'Parcel'],
  ['document', 'Document'],
  ['cheque', 'Cheque'],
  ['other', 'Other'],
];
export const CALL_PURPOSES: [CallPurpose, string][] = [
  ['enquiry', 'Enquiry'],
  ['parent', 'Parent'],
  ['complaint', 'Complaint'],
  ['vendor', 'Vendor'],
  ['official', 'Official'],
  ['other', 'Other'],
];

export const label = <T extends string>(list: [T, string][], v: T | string): string =>
  list.find((x) => x[0] === v)?.[1] ?? v;

export interface Summary {
  date: string;
  visitors_today: number;
  inside_now: number;
  gate_passes_today: number;
  post_today: number;
  post_pending: number;
  calls_today: number;
  follow_ups_due: number;
}

export interface Visitor {
  id: string;
  branch_id: string;
  name: string;
  phone: string;
  purpose: VisitPurpose;
  purpose_note: string;
  to_meet: string;
  employee_id: string | null;
  employee_name: string;
  id_proof: string;
  people: number;
  badge_no: string;
  in_at: string;
  out_at: string | null;
  notes: string;
}

export interface VisitorInput {
  branch_id: string;
  name: string;
  phone: string | null;
  purpose: VisitPurpose;
  purpose_note: string | null;
  to_meet: string | null;
  employee_id: string | null;
  id_proof: string | null;
  people: number;
  badge_no: string | null;
  notes: string | null;
}

export interface Pickup {
  guardian_id: string;
  name: string;
  relationship: string;
  phone: string;
  national_id: string;
  photo_file_id: string | null;
  can_pickup: boolean;
}

export interface PickupCard {
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  status: string;
  pickups: Pickup[];
  open_pass: GatePass | null;
}

export interface GatePass {
  id: string;
  branch_id: string;
  pass_no: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  guardian_id: string | null;
  picked_by_name: string;
  picked_by_relation: string;
  picked_by_phone: string;
  picked_by_id_no: string;
  authorised: boolean;
  override_reason: string;
  reason: string;
  out_at: string;
  returned_at: string | null;
  issued_by_name: string;
}

export interface GatePassInput {
  student_id: string;
  guardian_id: string | null;
  picked_by_name: string | null;
  picked_by_relation: string | null;
  picked_by_phone: string | null;
  picked_by_id_no: string | null;
  reason: string;
  override_reason: string | null;
}

export interface Postal {
  id: string;
  branch_id: string;
  direction: Direction;
  date: string;
  party: string;
  address: string;
  kind: PostKind;
  courier: string;
  reference_no: string;
  subject: string;
  internal_party: string;
  handed_over_at: string | null;
  handed_over_to: string;
  notes: string;
}

export interface PostalInput {
  branch_id: string;
  direction: Direction;
  date: string;
  party: string;
  address: string | null;
  kind: PostKind;
  courier: string | null;
  reference_no: string | null;
  subject: string | null;
  internal_party: string | null;
  notes: string | null;
}

export interface Call {
  id: string;
  branch_id: string;
  direction: Direction;
  called_at: string;
  name: string;
  phone: string;
  purpose: CallPurpose;
  notes: string;
  duration_minutes: number | null;
  follow_up_on: string | null;
  followed_up_at: string | null;
  follow_up_due: boolean;
}

export interface CallInput {
  branch_id: string;
  direction: Direction;
  name: string;
  phone: string | null;
  purpose: CallPurpose;
  notes: string | null;
  duration_minutes: number | null;
  follow_up_on: string | null;
}

/** A list filter: one day (or none), free text, plus a per-list flag. */
export interface DayFilter {
  date: string | null;
  q?: string;
}

export interface StudentHit {
  id: string;
  name: string;
  code: string;
  detail: string;
}

export interface EmployeeHit {
  id: string;
  name: string;
  code: string;
  detail: string;
}

/** Minutes a visitor has been (or was) inside. */
export function minutesInside(v: Pick<Visitor, 'in_at' | 'out_at'>, now = new Date()): number {
  const end = v.out_at ? new Date(v.out_at) : now;
  return Math.max(0, Math.round((end.getTime() - new Date(v.in_at).getTime()) / 60000));
}

/** "45 min" / "2 h 5 min". */
export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Who may collect the student without an override. */
export const allowedPickups = (c: PickupCard): Pickup[] => c.pickups.filter((p) => p.can_pickup);

/** The backend's messages are already written for people; fall back to field errors, then a default. */
export function foError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return p.errors?.[0]?.message ?? p.detail ?? fallback;
}
