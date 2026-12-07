import { toProblem } from '../../../core/http/api.models';
import { problemMessage } from '../../../core/http/problem';

export type ActivityType = 'club' | 'sport' | 'art' | 'music' | 'academic' | 'other';

export const TYPES: [ActivityType, string][] = [
  ['club', 'Club'],
  ['sport', 'Sport'],
  ['art', 'Art'],
  ['music', 'Music'],
  ['academic', 'Academic'],
  ['other', 'Other'],
];

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const typeLabel = (t: string): string => TYPES.find((x) => x[0] === t)?.[1] ?? t;

export interface Slot {
  weekday: number;
  start: string;
  end: string;
}

/** "Tue 15:00–16:30 · Thu 15:00–16:30". */
export function scheduleText(slots: Slot[]): string {
  return slots.map((s) => `${WEEKDAYS[s.weekday - 1]} ${s.start}–${s.end}`).join(' · ');
}

/** Problems with a schedule, or null when it's fine (mirrors the API's checks). */
export function scheduleError(slots: Slot[]): string | null {
  const ok = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  for (const s of slots) {
    if (!ok(s.start) || !ok(s.end)) return 'Give each meeting a start and end time.';
    if (s.end <= s.start) return 'A meeting must end after it starts.';
  }
  const sorted = [...slots].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i].weekday === sorted[i - 1].weekday && sorted[i].start < sorted[i - 1].end)
      return 'Two meetings on the same day overlap.';
  return null;
}

export interface Activity {
  id: string;
  branch_id: string;
  academic_year_id: string;
  year_name: string;
  name: string;
  type: ActivityType;
  description: string;
  incharge_employee_id: string | null;
  incharge_name: string;
  venue: string;
  schedule: Slot[];
  capacity: number | null;
  fee_minor: number;
  status: 'active' | 'archived';
  member_count: number;
  can_manage_members: boolean;
  created_at: string;
}

export interface ActivityInput {
  academic_year_id: string;
  name: string;
  type: ActivityType;
  description: string | null;
  incharge_employee_id: string | null;
  venue: string | null;
  schedule: Slot[];
  capacity: number | null;
  fee_minor: number;
}

export interface Member {
  id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  role: string;
  joined_on: string;
  left_on: string | null;
  invoice_id: string | null;
  invoice_no: string;
}

export interface JoinInput {
  student_ids: string[];
  role: string | null;
  waive_fee: boolean;
}

export interface Membership {
  activity_id: string;
  member_id: string;
  name: string;
  type: ActivityType;
  venue: string;
  schedule: Slot[];
  incharge_name: string;
  year_name: string;
  role: string;
  joined_on: string;
}

export interface ActivityFilter {
  type: string;
  q: string;
  mine: boolean;
  archived: boolean;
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

export function aError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { fallback: fallback });
}
