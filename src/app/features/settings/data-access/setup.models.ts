/** Calendar, infrastructure, settings-registry and number-sequence shapes (backend `school` module). */

export type EventType = 'holiday' | 'event' | 'exam' | 'ptm' | 'vacation' | 'other';

export interface CalendarEvent {
  id: string;
  /** null = every branch. */
  branch_id: string | null;
  academic_year_id: string | null;
  type: EventType;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string;
  all_day: boolean;
  is_working_day: boolean;
  created_at: string;
}

export interface EventInput {
  branch_id?: string | null;
  type: EventType;
  title: string;
  description?: string | null;
  start_date: string;
  end_date: string;
  is_working_day: boolean;
}

export interface WeeklyOffs {
  branch_id: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekdays: number[];
}

export const EVENT_TYPES: { value: EventType; label: string; closed: boolean }[] = [
  { value: 'holiday', label: 'Holiday', closed: true },
  { value: 'vacation', label: 'Vacation', closed: true },
  { value: 'event', label: 'Event', closed: false },
  { value: 'exam', label: 'Exam', closed: false },
  { value: 'ptm', label: 'Parent–teacher meeting', closed: false },
  { value: 'other', label: 'Other', closed: false },
];

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface Building {
  id: string;
  branch_id: string;
  name: string;
  floors: number | null;
  room_count: number;
}

export type RoomType = 'classroom' | 'lab' | 'hall' | 'library' | 'office' | 'other';

export interface Room {
  id: string;
  branch_id: string;
  building_id: string | null;
  building_name?: string;
  name: string;
  code: string;
  type: RoomType;
  capacity: number | null;
}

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

export const ROOM_TYPES: RoomType[] = ['classroom', 'lab', 'hall', 'library', 'office', 'other'];

export interface Setting {
  key: string;
  description: string;
  value: unknown;
  source: 'default' | 'school' | 'branch';
  /** May be overridden per branch. */
  branch_level: boolean;
}

export interface NumberSequence {
  id: string;
  branch_id: string | null;
  academic_year_id: string | null;
  kind: string;
  prefix: string;
  next_value: number;
  padding: number;
  preview: string;
}

export interface LateFeePolicy {
  enabled: boolean;
  grace_days: number;
  type: 'fixed' | 'per_day' | 'percentage';
  amount_minor: number;
  percent?: number;
  max_amount_minor?: number;
}

export interface GradeBand {
  min: number;
  grade: string;
}

export interface GradingScale {
  type: 'percentage';
  bands: GradeBand[];
}

/** "PRE" + 42 padded to 5 → "PRE00042" (mirrors the backend preview). */
export function sequencePreview(prefix: string, next: number, padding: number): string {
  return prefix + String(Math.max(1, Math.trunc(next) || 1)).padStart(padding, '0');
}

/** "1,250.5" → 125050 (2 minor digits). Integer maths only; null when not a valid amount. */
export function toMinor(text: string): number | null {
  const s = text.replace(/,/g, '').trim();
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** 125050 → "1250.50"; whole amounts drop the decimals ("1250"). */
export function fromMinor(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const frac = Math.abs(minor % 100);
  return frac ? `${whole}.${String(frac).padStart(2, '0')}` : String(whole);
}

/** Grading bands are valid when grades are named, mins are 0–100, distinct, and one band starts at 0. */
export function checkBands(bands: GradeBand[]): string | null {
  if (!bands.length) return 'Add at least one grade.';
  if (bands.some((b) => !b.grade.trim())) return 'Every band needs a grade.';
  if (bands.some((b) => !Number.isInteger(b.min) || b.min < 0 || b.min > 100))
    return 'Minimum marks must be whole numbers from 0 to 100.';
  if (new Set(bands.map((b) => b.min)).size !== bands.length) return 'Two bands share a minimum.';
  if (!bands.some((b) => b.min === 0)) return 'One band must start at 0.';
  return null;
}
