import { toProblem } from '../../../core/http/api.models';
import { problemMessage } from '../../../core/http/problem';

/** Hostel (M18, 4.11a, D070). */
export type HostelType = 'boys' | 'girls' | 'mixed' | 'staff';

export const HOSTEL_TYPES: [HostelType, string][] = [
  ['boys', 'Boys'],
  ['girls', 'Girls'],
  ['mixed', 'Mixed'],
  ['staff', 'Staff'],
];
export const typeLabel = (t: string) => HOSTEL_TYPES.find((x) => x[0] === t)?.[1] ?? t;

export interface HostelInput {
  branch_id: string;
  name: string;
  type: HostelType;
  warden_employee_id?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface Room {
  id: string;
  hostel_id: string;
  floor: string;
  room_no: string;
  capacity: number;
  fee_minor: number;
  notes: string;
  active: boolean;
  occupied: number;
}

export interface RoomInput {
  floor: string;
  room_no: string;
  capacity: number;
  fee_minor: number;
  notes?: string | null;
  active?: boolean;
}

export interface Hostel {
  id: string;
  branch_id: string;
  branch_name: string;
  name: string;
  type: HostelType;
  warden_employee_id: string | null;
  warden_name: string;
  warden_phone: string;
  phone: string;
  address: string;
  notes: string;
  active: boolean;
  rooms: number;
  beds: number;
  occupied: number;
  created_at: string;
  room_list?: Room[];
}

export interface Bed {
  bed_no: number;
  allocation_id: string | null;
  student_id: string | null;
  student_name: string;
  admission_no: string;
  class_name: string;
  to_date: string | null;
}

export interface Allocation {
  id: string;
  academic_year_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  gender: string;
  class_name: string;
  hostel_id: string;
  hostel_name: string;
  room_id: string;
  room_no: string;
  floor: string;
  bed_no: number;
  fee_minor: number;
  from_date: string;
  to_date: string | null;
  notes: string;
  active: boolean;
}

export interface AllocationFilter {
  hostel_id?: string;
  student_id?: string;
  q?: string;
  /** Only stays covering this day. */
  active_on?: string;
}

export interface AllocateInput {
  student_id: string;
  academic_year_id: string;
  room_id: string;
  bed_no?: number;
  from_date: string;
  to_date?: string;
  notes?: string;
}

export interface MoveInput {
  room_id: string;
  bed_no?: number;
  from_date: string;
}

export interface MyStay {
  id: string;
  hostel_name: string;
  hostel_phone: string;
  address: string;
  room_no: string;
  floor: string;
  bed_no: number;
  from_date: string;
  to_date: string | null;
  warden_name: string;
  warden_phone: string;
}

export interface Person {
  id: string;
  name: string;
  code: string;
  detail: string;
}

export interface Child {
  student_id: string;
  full_name: string;
}

/** Whole percent of beds taken (0 when there are none). */
export const occupancy = (taken: number, beds: number) =>
  beds ? Math.round((taken / beds) * 100) : 0;

export const HS_ERRORS: Record<string, string> = {
  duplicate_hostel: 'A hostel with this name already exists at the branch.',
  duplicate_room: 'This hostel already has a room with this number.',
  hostel_in_use: 'Students have stayed here; archive the hostel instead.',
  room_in_use: 'Students have stayed in this room; archive it instead.',
  hostel_occupied: 'Students are placed here now or later; move them out first.',
  capacity_in_use: 'A bed above the new capacity is taken; move that student first.',
  type_in_use: 'Students placed here don’t fit the new hostel type.',
  not_enrolled: 'The student isn’t enrolled in this academic year.',
  wrong_hostel: 'This hostel doesn’t take this student (boys, girls or staff only).',
  room_inactive: 'The room or hostel is archived.',
  outside_year: 'The dates must fall inside the academic year.',
  already_allocated: 'The student already has a hostel bed on some of these days.',
  bed_taken: 'Someone else has this bed on some of these days.',
  room_full: 'Every bed in this room is taken on some of these days.',
  already_ended: 'This stay has already ended.',
  already_started: 'This stay has started; end it instead.',
  year_closed: 'This academic year is closed.',
  not_resident: 'The student doesn’t have a bed in this hostel then.',
  already_out: 'This visitor has already left.',
  outpass_overlap: 'The student already has an out-pass for some of this time.',
  outpass_state: 'The out-pass can’t do that now; refresh to see where it is.',
};

export function hsError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { codes: HS_ERRORS, fallback: fallback });
}

// ── Hostel life (4.11b, D071) ──

export type Meal = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export const MEALS: [Meal, string][] = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['snack', 'Snack'],
  ['dinner', 'Dinner'],
];
/** Weekdays Monday first; the number is the API's (0 = Sunday). */
export const WEEKDAYS: [number, string][] = [
  [1, 'Monday'],
  [2, 'Tuesday'],
  [3, 'Wednesday'],
  [4, 'Thursday'],
  [5, 'Friday'],
  [6, 'Saturday'],
  [0, 'Sunday'],
];

export interface MenuItem {
  weekday: number;
  meal: Meal;
  items: string;
}

export interface MyMenu {
  hostel_id: string;
  hostel_name: string;
  items: MenuItem[];
}

/** What is served at a meal on a weekday ('' when nothing is set). */
export const served = (menu: MenuItem[], weekday: number, meal: Meal) =>
  menu.find((m) => m.weekday === weekday && m.meal === meal)?.items ?? '';

export interface Visitor {
  id: string;
  hostel_id: string;
  hostel_name: string;
  student_id: string | null;
  student_name: string;
  visitor_name: string;
  relation: string;
  phone: string;
  id_no: string;
  purpose: string;
  in_at: string;
  out_at: string | null;
  logged_by_name: string;
}

export interface VisitorInput {
  hostel_id: string;
  student_id?: string;
  visitor_name: string;
  relation?: string;
  phone?: string;
  id_no?: string;
  purpose?: string;
}

export interface VisitorFilter {
  hostel_id?: string;
  date?: string;
  inside?: boolean;
}

export type OutpassStatus =
  'requested' | 'approved' | 'rejected' | 'out' | 'returned' | 'cancelled';

export const OUTPASS_STATUS: Record<OutpassStatus, string> = {
  requested: 'Asked',
  approved: 'Approved',
  rejected: 'Turned down',
  out: 'Out',
  returned: 'Back',
  cancelled: 'Cancelled',
};

export const outpassTone = (o: { status: OutpassStatus; overdue: boolean }) =>
  o.overdue
    ? 'danger'
    : (
        {
          requested: 'warning',
          approved: 'info',
          rejected: 'neutral',
          out: 'primary',
          returned: 'success',
          cancelled: 'neutral',
        } as const
      )[o.status];

export interface Outpass {
  id: string;
  hostel_id: string;
  hostel_name: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  reason: string;
  out_at: string;
  expected_in_at: string;
  escort_name: string;
  status: OutpassStatus;
  by_family: boolean;
  requested_by_name: string;
  decided_by_name: string;
  decided_at: string | null;
  decision_note: string;
  left_at: string | null;
  returned_at: string | null;
  overdue: boolean;
  created_at: string;
}

export interface OutpassInput {
  student_id: string;
  reason: string;
  out_at: string;
  expected_in_at: string;
  escort_name?: string;
}

export interface OutpassFilter {
  hostel_id?: string;
  student_id?: string;
  /** "open" = asked, approved or out. */
  status?: string;
}

/** A pass can be cancelled until the student leaves. */
export const canCancel = (o: Outpass) => o.status === 'requested' || o.status === 'approved';

/** A `datetime-local` input value for an instant (local time, minutes). */
export function localInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The next whole hour from now plus `hours`. */
export function nextHour(hours = 0): Date {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1 + hours);
  return d;
}
