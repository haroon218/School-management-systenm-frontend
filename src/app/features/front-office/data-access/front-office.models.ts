import { toProblem } from '../../../core/http/api.models';
import { problemMessage } from '../../../core/http/problem';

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
  return problemMessage(p, { fallback: fallback });
}

// ── Complaints (4.6, D064) ──

export type ComplaintStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type ComplaintCategory =
  'academic' | 'fees' | 'transport' | 'facilities' | 'staff' | 'safety' | 'other';
export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export type ComplaintSource = 'walk_in' | 'phone' | 'email' | 'letter' | 'portal' | 'staff';

export const COMPLAINT_CATEGORIES: [ComplaintCategory, string][] = [
  ['academic', 'Academic'],
  ['fees', 'Fees'],
  ['transport', 'Transport'],
  ['facilities', 'Facilities'],
  ['staff', 'Staff conduct'],
  ['safety', 'Safety'],
  ['other', 'Other'],
];
export const PRIORITIES: [Priority, string][] = [
  ['low', 'Low'],
  ['normal', 'Normal'],
  ['high', 'High'],
  ['urgent', 'Urgent'],
];
export const COMPLAINT_STATUSES: [ComplaintStatus, string][] = [
  ['open', 'Open'],
  ['in_progress', 'In progress'],
  ['resolved', 'Resolved'],
  ['closed', 'Closed'],
];
export const SOURCES: [ComplaintSource, string][] = [
  ['walk_in', 'In person'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['letter', 'Letter'],
  ['staff', 'Staff member'],
  ['portal', 'Parent portal'],
];

export interface ComplaintUpdate {
  id: string;
  author_name: string;
  by_family: boolean;
  from_status?: string;
  to_status?: string;
  note: string;
  internal: boolean;
  created_at: string;
}

export interface Complaint {
  id: string;
  branch_id: string;
  complaint_no: string;
  source: ComplaintSource;
  raised_by_name: string;
  raised_by_phone?: string;
  from_portal: boolean;
  student_id: string | null;
  student_name: string;
  admission_no: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
  priority: Priority;
  status: ComplaintStatus;
  assigned_to?: string | null;
  assigned_name?: string;
  resolution: string;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  updates?: ComplaintUpdate[];
}

export interface ComplaintSummary {
  open: number;
  in_progress: number;
  high_priority: number;
  unassigned: number;
  resolved_last_30_days: number;
}

export interface ComplaintFilter {
  status: string;
  category: string;
  q: string;
  mine: boolean;
}

export interface ComplaintInput {
  branch_id: string;
  source: Exclude<ComplaintSource, 'portal'>;
  raised_by_name: string;
  raised_by_phone: string | null;
  student_id: string | null;
  category: ComplaintCategory;
  subject: string;
  description: string;
  priority: Priority;
  assigned_to: string | null;
}

export interface TriageInput {
  category: ComplaintCategory;
  priority: Priority;
  assigned_to: string | null;
}

export interface FamilyComplaintInput {
  student_id: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
}

export interface Child {
  student_id: string;
  full_name: string;
}

/** Where a complaint may go next (closed is final; resolved can be reopened) — mirrors D064. */
export function nextStatuses(s: ComplaintStatus): ComplaintStatus[] {
  switch (s) {
    case 'open':
      return ['in_progress', 'resolved', 'closed'];
    case 'in_progress':
      return ['resolved', 'closed'];
    case 'resolved':
      return ['in_progress', 'closed'];
    default:
      return [];
  }
}

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export const statusTone = (s: ComplaintStatus): Tone =>
  ({ open: 'warning', in_progress: 'info', resolved: 'success', closed: 'neutral' })[s] as Tone;

export const priorityTone = (p: Priority): Tone =>
  ({ low: 'neutral', normal: 'neutral', high: 'warning', urgent: 'danger' })[p] as Tone;

/** The line a trail entry shows: "Resolved", "Reopened", or nothing for a plain note. */
export function updateTitle(u: ComplaintUpdate): string {
  if (!u.to_status) return '';
  if (u.from_status === 'resolved' && u.to_status === 'in_progress') return 'Reopened';
  return label(COMPLAINT_STATUSES, u.to_status);
}
