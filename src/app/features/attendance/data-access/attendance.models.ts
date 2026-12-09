import type { BadgeTone } from '../../../shared/ui';

/** Mirrors the backend M08 attendance API (`/attendance/*`, `/staff-attendance`). */
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'leave' | 'excused';

export interface StatusMeta {
  label: string;
  /** Letter shown in register cells and buttons. */
  short: string;
  /** Keyboard shortcut on the marking grid. */
  key: string;
  tone: BadgeTone;
}

export const STATUS_META: Record<AttendanceStatus, StatusMeta> = {
  present: { label: 'Present', short: 'P', key: 'p', tone: 'success' },
  absent: { label: 'Absent', short: 'A', key: 'a', tone: 'danger' },
  late: { label: 'Late', short: 'L', key: 'l', tone: 'warning' },
  half_day: { label: 'Half day', short: 'H', key: 'h', tone: 'info' },
  leave: { label: 'Leave', short: 'Lv', key: 'v', tone: 'primary' },
  excused: { label: 'Excused', short: 'E', key: 'e', tone: 'neutral' },
};

export const STUDENT_STATUSES: AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'half_day',
  'leave',
  'excused',
];
export const STAFF_STATUSES: AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'half_day',
  'leave',
];

export interface AttendanceCounts {
  present: number;
  absent: number;
  late: number;
  half_day: number;
  leave: number;
  excused: number;
  total: number;
}

export const emptyCounts = (): AttendanceCounts => ({
  present: 0,
  absent: 0,
  late: 0,
  half_day: 0,
  leave: 0,
  excused: 0,
  total: 0,
});

/** Tallies statuses (null = not marked, skipped). */
export function countMarks(statuses: readonly (AttendanceStatus | null | '')[]): AttendanceCounts {
  const c = emptyCounts();
  for (const s of statuses) {
    if (!s) continue;
    c[s]++;
    c.total++;
  }
  return c;
}

/**
 * Attendance % to one decimal — the backend's rule: (present + late + ½ half day) over marks that
 * aren't excused; leave counts against it. Null when nothing countable is marked.
 */
export function percentage(c: AttendanceCounts): number | null {
  const den = c.total - c.excused;
  if (den <= 0) return null;
  return Math.round(((c.present + c.late + c.half_day / 2) / den) * 1000) / 10;
}

/** ≥ 90 % good, ≥ 75 % watch, below that a concern. */
export function pctTone(p: number | null | undefined): BadgeTone {
  if (p == null) return 'neutral';
  return p >= 90 ? 'success' : p >= 75 ? 'warning' : 'danger';
}

export type EditBlock =
  'future' | 'out_of_year' | 'year_closed' | 'closed_day' | 'locked' | 'edit_window';

export const EDIT_BLOCK_TEXT: Record<EditBlock, string> = {
  future: "Attendance can't be taken for a future date.",
  out_of_year: "This date is outside the section's academic year.",
  year_closed: 'This academic year is closed.',
  closed_day: 'The school is closed on this date.',
  locked: 'This register is locked.',
  edit_window: 'This date is past the attendance edit window.',
};

export const closedLabel = (reason: string | null | undefined): string =>
  !reason ? '' : reason === 'weekly_off' ? 'Weekly off' : reason;

export const ATTENDANCE_ERRORS: Record<string, string> = {
  not_your_section: 'You can only take attendance for sections you teach.',
  closed_day: 'The school is closed on this date.',
  academic_year_closed: 'This academic year is closed.',
  attendance_locked: 'This register is locked.',
  edit_window_passed: 'This date is past the attendance edit window.',
  section_empty: 'This section has no students on this date.',
  no_staff: 'This branch has no staff on this date.',
};

export interface SectionRef {
  id: string;
  name: string;
  class_id: string;
  class_name: string;
  branch_id: string;
  academic_year_id: string;
  academic_year_name: string;
}

export interface SessionInfo {
  id: string;
  taken_by: string | null;
  taken_by_name: string;
  taken_at: string;
  updated_at: string;
  is_locked: boolean;
}

export interface DayStudent {
  student_id: string;
  admission_no: string;
  full_name: string;
  roll_no: string | null;
  photo_file_id: string | null;
  status: AttendanceStatus | null;
  remarks: string | null;
}

export interface SectionDay {
  section: SectionRef;
  date: string;
  closed_reason: string | null;
  session: SessionInfo | null;
  edit_block: EditBlock | null;
  editable: boolean;
  can_override: boolean;
  counts: AttendanceCounts;
  percentage: number | null;
  students: DayStudent[];
  /** `period` when the section has timetabled lessons that day (registers can be per lesson). */
  mode?: 'daily' | 'period';
  lessons?: Lesson[];
  /** The lesson this register is for; null for the daily register. */
  period?: Lesson | null;
}

/** A timetabled lesson a per-period register can be taken for. */
export interface Lesson {
  period_id: string;
  period_name: string;
  start_time: string;
  end_time: string;
  subject_id: string | null;
  subject_name: string;
  teacher_id: string | null;
  teacher_name: string;
  substituted: boolean;
  marked: boolean;
}

export interface MarkRecord {
  student_id?: string;
  employee_id?: string;
  status: AttendanceStatus;
  remarks?: string;
  /** Staff only (D106): left before the end of the day. */
  early_leave?: boolean;
  /** Staff only (D106): overtime worked, in minutes (0–960). */
  overtime_minutes?: number;
}

export interface MarkRequest {
  date: string;
  /** Per-period register; omit for the daily register. */
  period_id?: string;
  default_status?: AttendanceStatus;
  records: MarkRecord[];
}

export interface RegisterDay {
  date: string;
  closed_reason: string | null;
  marked: boolean;
}

export interface RegisterStudent {
  student_id: string;
  admission_no: string;
  full_name: string;
  roll_no: string | null;
  /** Lines up with `Register.days`; '' = not marked. */
  statuses: (AttendanceStatus | '')[];
  counts: AttendanceCounts;
  percentage: number | null;
}

export interface Register {
  section: SectionRef;
  month: string;
  days: RegisterDay[];
  working_days: number;
  marked_days: number;
  totals: AttendanceCounts;
  percentage: number | null;
  students: RegisterStudent[];
}

export interface YearRef {
  id: string;
  name: string;
  status: string;
}

export interface StudentAttendance {
  student_id: string;
  full_name: string;
  admission_no: string;
  academic_year: YearRef | null;
  years: YearRef[];
  counts: AttendanceCounts;
  percentage: number | null;
  months: { month: string; counts: AttendanceCounts; percentage: number | null }[];
  recent: { date: string; status: AttendanceStatus; remarks: string | null }[];
}

export interface DailySection {
  section_id: string;
  section_name: string;
  class_id: string;
  class_name: string;
  students: number;
  marked: boolean;
  taken_at: string | null;
  counts: AttendanceCounts;
  percentage: number | null;
}

export interface Daily {
  branch_id: string;
  date: string;
  closed_reason: string | null;
  sections_total: number;
  sections_marked: number;
  totals: AttendanceCounts;
  percentage: number | null;
  sections: DailySection[];
}

export interface StaffRow {
  employee_id: string;
  employee_code: string;
  full_name: string;
  designation_name: string;
  status: AttendanceStatus | null;
  remarks: string | null;
  early_leave: boolean;
  overtime_minutes: number;
}

export interface StaffDay {
  branch_id: string;
  date: string;
  closed_reason: string | null;
  edit_block: EditBlock | null;
  editable: boolean;
  can_override: boolean;
  marked: boolean;
  counts: AttendanceCounts;
  employees: StaffRow[];
}

export interface StaffMarkRequest extends MarkRequest {
  branch_id: string;
}

/** "Class 3 · B" */
export const sectionLabel = (s: { class_name: string; section_name?: string; name?: string }) =>
  `${s.class_name} · ${s.section_name ?? s.name ?? ''}`;

/** The monthly register as CSV (one row per student, one column per day, then totals). */
export function registerCsv(r: Register): string {
  const esc = (v: string | number | null) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = [
    'Roll',
    'Admission no',
    'Student',
    ...r.days.map((d) => d.date.slice(8)),
    'Present',
    'Absent',
    'Late',
    'Half day',
    'Leave',
    'Excused',
    'Attendance %',
  ];
  const rows = r.students.map((s) => [
    s.roll_no,
    s.admission_no,
    s.full_name,
    ...s.statuses.map((x) => (x ? STATUS_META[x].short : '')),
    s.counts.present,
    s.counts.absent,
    s.counts.late,
    s.counts.half_day,
    s.counts.leave,
    s.counts.excused,
    s.percentage,
  ]);
  return [head, ...rows].map((row) => row.map(esc).join(',')).join('\n');
}

/** Statuses where someone came in, so early leaving and overtime can be recorded (D106). */
export const CAME_IN: AttendanceStatus[] = ['present', 'late', 'half_day'];

/** Overtime typed in hours ("1.5") as minutes; null when it isn't 0–16 hours. */
export function overtimeMinutes(hours: string): number | null {
  const t = hours.trim();
  if (!t) return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const m = Math.round(Number(t) * 60);
  return m <= 960 ? m : null;
}
