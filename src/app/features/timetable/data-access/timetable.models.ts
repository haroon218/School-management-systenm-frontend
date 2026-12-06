/** Mirrors the backend M09 timetable API (`/timetable/*`). Weekdays follow JS/Go: 0 = Sunday. */

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Display order: the school week starts on Monday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface Period {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
  sort: number;
}

export interface BellSchedule {
  id: string;
  branch_id: string;
  academic_year_id: string;
  name: string;
  weekdays: number[];
  periods: Period[];
  updated_at: string;
}

export interface PeriodInput {
  id?: string;
  name: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
}

export interface ScheduleInput {
  branch_id?: string;
  academic_year_id?: string;
  name: string;
  weekdays: number[];
  periods: PeriodInput[];
}

export interface Slot {
  id: string;
  weekday: number;
  period_id: string;
  period_name: string;
  start_time: string;
  end_time: string;
  section_id: string;
  section_name: string;
  class_name: string;
  subject_id: string | null;
  subject_name: string;
  subject_color: string | null;
  employee_id: string | null;
  employee_name: string;
  room_id: string | null;
  room_name: string;
}

export type VersionStatus = 'draft' | 'published' | 'archived';

export interface TimetableVersion {
  id: string;
  version: number;
  status: VersionStatus;
  effective_from: string | null;
  published_at: string | null;
  published_by_name: string;
  updated_at: string;
  slots?: Slot[];
}

/** A lesson breaking a hard rule: a clash with another section, or a teacher's limit (D088). */
export interface Conflict {
  weekday: number;
  period_id: string;
  kind: 'teacher' | 'room' | 'max_periods' | 'unavailable';
  other_section_id: string | null;
  other_section_name: string;
  other_class_name: string;
  other_period_name: string;
  /** Set for max_periods / unavailable. */
  detail?: string;
}

/** One line explaining a clash. */
export function conflictText(c: Conflict): string {
  if (c.kind === 'max_periods' || c.kind === 'unavailable')
    return c.detail ?? 'Breaks a teacher’s limit.';
  return `${c.kind === 'teacher' ? 'Teacher' : 'Room'} is busy with ${c.other_class_name} · ${c.other_section_name} (${c.other_period_name})`;
}

/** "2 clashes with other sections · 1 teacher limit" — the clash count by kind. */
export function clashText(cs: readonly Conflict[]): string {
  const limits = cs.filter((c) => c.kind === 'max_periods' || c.kind === 'unavailable').length;
  const clashes = cs.length - limits;
  const parts: string[] = [];
  if (clashes) parts.push(`${clashes} clash${clashes === 1 ? '' : 'es'} with other sections`);
  if (limits) parts.push(`${limits} teacher limit${limits === 1 ? '' : 's'} broken`);
  return parts.join(' · ');
}

// ── Teacher limits and generation (5.12, D088) ─────────────────────────

export interface Unavailable {
  weekday: number;
  period_id: string;
  period_name: string;
  start_time: string;
  end_time: string;
}

export interface TeacherConstraint {
  employee_id: string;
  full_name: string;
  employee_code: string;
  teaches: boolean;
  max_periods_per_day: number | null;
  note: string | null;
  unavailable: Unavailable[];
  /** Published lessons per weekday, index 0 = Sunday. */
  load: number[];
}

export interface ConstraintInput {
  academic_year_id: string;
  max_periods_per_day: number | null;
  note: string | null;
  unavailable: { weekday: number; period_id: string }[];
}

export type GenerateMode = 'fill' | 'replace';

export interface GenerateResult {
  timetable: SectionTimetable;
  placed: number;
  unplaced: { subject_id: string; subject_name: string; missing: number; reason: string }[];
  no_teacher: string[];
  no_targets: boolean;
  duration_ms: number;
}

/** The busiest day's lessons and whether any day goes over the limit. */
export function loadSummary(c: Pick<TeacherConstraint, 'load' | 'max_periods_per_day'>): {
  week: number;
  peak: number;
  over: boolean;
} {
  const week = c.load.reduce((a, b) => a + b, 0);
  const peak = Math.max(0, ...c.load);
  return { week, peak, over: c.max_periods_per_day != null && peak > c.max_periods_per_day };
}

export interface SubjectLoad {
  subject_id: string;
  subject_name: string;
  periods_per_week: number | null;
  scheduled: number;
}

export interface SectionTimetable {
  section: {
    id: string;
    name: string;
    class_id: string;
    class_name: string;
    branch_id: string;
    academic_year_id: string;
    academic_year_name: string;
    year_closed: boolean;
  };
  schedules: BellSchedule[];
  published: TimetableVersion | null;
  draft: TimetableVersion | null;
  history: TimetableVersion[];
  conflicts: Conflict[];
  subject_load: SubjectLoad[];
}

export interface SlotInput {
  weekday: number;
  period_id: string;
  subject_id: string | null;
  employee_id: string | null;
  room_id: string | null;
}

export interface LookupSection {
  id: string;
  name: string;
  class_id: string;
  class_name: string;
}
export interface LookupStaff {
  id: string;
  full_name: string;
  employee_code: string;
  teaches: boolean;
}
export interface LookupRoom {
  id: string;
  name: string;
  code: string;
}
export interface Assignment {
  section_id: string;
  subject_id: string;
  employee_id: string;
}
export interface Lookups {
  sections: LookupSection[];
  staff: LookupStaff[];
  rooms: LookupRoom[];
  assignments: Assignment[];
}

export interface SubLesson {
  id: string;
  date: string;
  slot: Slot;
  original_employee_id: string | null;
  original_employee_name: string;
  substitute_employee_id: string;
  substitute_employee_name: string;
  reason: string | null;
}

export interface Week {
  date: string;
  week_start: string;
  employee?: { id: string; full_name: string; employee_code: string };
  room?: { id: string; name: string; code: string; capacity: number | null };
  slots: Slot[];
  substitutions: SubLesson[];
}

export interface AbsentTeacher {
  employee_id: string;
  full_name: string;
  status: 'absent' | 'leave';
  lessons: number;
  covered: number;
}

export interface DayLesson {
  slot: Slot;
  teacher_absent: boolean;
  substitution: SubLesson | null;
}

export interface SubstitutionDay {
  date: string;
  weekday: number;
  closed_reason: string | null;
  absent: AbsentTeacher[];
  lessons: DayLesson[];
}

export interface Candidate {
  employee_id: string;
  full_name: string;
  free: boolean;
  teaches_subject: boolean;
  periods_today: number;
}

export interface SubstituteRequest {
  slot_id: string;
  date: string;
  substitute_employee_id: string;
  reason?: string;
}

/** Friendly messages for backend error codes. */
export const TIMETABLE_ERRORS: Record<string, string> = {
  weekday_taken: 'Another schedule already covers one of these days.',
  weekday_in_use: 'Timetables have lessons on a day you removed.',
  period_in_use: 'A period you removed or turned into a break has lessons or attendance registers.',
  schedule_in_use: 'Timetables or attendance registers use this schedule.',
  name_taken: 'A schedule with this name already exists.',
  timetable_conflicts:
    'Some lessons clash with other sections or break a teacher’s limits. Resolve them first.',
  no_bell_schedule: 'Set up a bell schedule for this branch and year first.',
  timetable_empty: 'Add lessons before publishing.',
  no_draft: 'There is no draft to publish.',
  academic_year_closed: 'This academic year is closed.',
  substitute_busy: 'That teacher has another lesson at this time.',
  not_on_date: 'This lesson isn’t held on that date.',
};

/** `HH:MM` → minutes. */
export function minutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function overlaps(a: { start_time: string; end_time: string }, b: typeof a): boolean {
  return a.start_time < b.end_time && b.start_time < a.end_time;
}

/** The weekdays any schedule covers, Monday first. */
export function gridDays(schedules: BellSchedule[]): number[] {
  const set = new Set(schedules.flatMap((s) => s.weekdays));
  return WEEK_ORDER.filter((d) => set.has(d));
}

/** The schedule a weekday follows, if any. */
export function scheduleFor(schedules: BellSchedule[], day: number): BellSchedule | undefined {
  return schedules.find((s) => s.weekdays.includes(day));
}

/** The schedule most days follow (its periods label the grid rows). */
export function mainSchedule(schedules: BellSchedule[]): BellSchedule | undefined {
  return [...schedules].sort((a, b) => b.weekdays.length - a.weekdays.length)[0];
}

/** Rows of the week grid: as many as the longest schedule has periods. */
export function gridRowCount(schedules: BellSchedule[]): number {
  return Math.max(0, ...schedules.map((s) => s.periods.length));
}

/** The period in row `row` on `day` (schedules are aligned by position). */
export function cellPeriod(
  schedules: BellSchedule[],
  day: number,
  row: number,
): Period | undefined {
  return scheduleFor(schedules, day)?.periods[row];
}

export const slotKey = (weekday: number, periodId: string) => `${weekday}|${periodId}`;

export function toInputs(slots: Slot[]): Map<string, SlotInput> {
  return new Map(
    slots.map((s) => [
      slotKey(s.weekday, s.period_id),
      {
        weekday: s.weekday,
        period_id: s.period_id,
        subject_id: s.subject_id,
        employee_id: s.employee_id,
        room_id: s.room_id,
      },
    ]),
  );
}

/** Lessons scheduled per subject in a working copy. */
export function subjectCounts(slots: Iterable<SlotInput>): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of slots) if (s.subject_id) out.set(s.subject_id, (out.get(s.subject_id) ?? 0) + 1);
  return out;
}

/** The teacher assigned to a section's subject (primary first), if any. */
export function assignedTeacher(
  assignments: Assignment[],
  sectionId: string,
  subjectId: string,
): string | null {
  return (
    assignments.find((a) => a.section_id === sectionId && a.subject_id === subjectId)
      ?.employee_id ?? null
  );
}

/** Clashes grouped by cell. */
export function conflictsByCell(conflicts: Conflict[]): Map<string, Conflict[]> {
  const out = new Map<string, Conflict[]>();
  for (const c of conflicts) {
    const k = slotKey(c.weekday, c.period_id);
    out.set(k, [...(out.get(k) ?? []), c]);
  }
  return out;
}

/** Dates (YYYY-MM-DD) of each weekday in the week starting Monday `weekStart`. */
export function weekDates(weekStart: string): Record<number, string> {
  const out: Record<number, string> = {};
  const d = new Date(`${weekStart}T00:00:00Z`);
  for (let i = 0; i < 7; i++) {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() + i);
    out[x.getUTCDay()] = x.toISOString().slice(0, 10);
  }
  return out;
}

/** Validates a schedule form client-side (the server re-checks). Returns messages per field. */
export function scheduleErrors(s: ScheduleInput): string[] {
  const errs: string[] = [];
  if (!s.name.trim()) errs.push('Name the schedule.');
  if (!s.weekdays.length) errs.push('Pick at least one day.');
  if (!s.periods.length) errs.push('Add at least one period.');
  const spans: { i: number; from: number; to: number }[] = [];
  s.periods.forEach((p, i) => {
    if (!p.name.trim()) errs.push(`Row ${i + 1}: name the period.`);
    if (!/^\d{2}:\d{2}$/.test(p.start_time) || !/^\d{2}:\d{2}$/.test(p.end_time)) {
      errs.push(`Row ${i + 1}: enter start and end times.`);
    } else if (p.end_time <= p.start_time) {
      errs.push(`${p.name || `Row ${i + 1}`} must end after it starts.`);
    } else {
      spans.push({ i, from: minutes(p.start_time), to: minutes(p.end_time) });
    }
  });
  spans.sort((a, b) => a.from - b.from);
  for (let k = 1; k < spans.length; k++) {
    if (spans[k].from < spans[k - 1].to) {
      errs.push(`${s.periods[spans[k].i].name} overlaps ${s.periods[spans[k - 1].i].name}.`);
    }
  }
  return errs;
}

/** A soft colour class for a subject chip, from a stable hash (token-based; never danger, which marks clashes). */
const CHIP = [
  'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200',
  'bg-success-soft text-success',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
  'bg-surface-3 text-fg',
];
export function subjectTone(subjectId: string | null): string {
  if (!subjectId) return CHIP[CHIP.length - 1];
  let h = 0;
  for (const c of subjectId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CHIP[h % (CHIP.length - 1)];
}
