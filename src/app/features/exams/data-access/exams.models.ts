/** Mirrors the backend M10 exams API (`/exams/*`, 2.3). Marks are JSON numbers with at most two decimals. */

import type { Session } from './seating.models';
import type { ExamKind, ReexamLink } from './reexam.models';
import type { BadgeTone } from '../../../shared/ui';

export interface Band {
  min_percent: number;
  max_percent: number;
  grade: string;
  grade_point: number | null;
  remark: string;
  is_fail: boolean;
}

export type ScaleType = 'grade' | 'gpa';

export interface GradingScale {
  id: string;
  name: string;
  type: ScaleType;
  is_default: boolean;
  in_use: boolean;
  bands: Band[];
  updated_at: string;
}

export interface ScaleInput {
  name: string;
  type: ScaleType;
  is_default: boolean;
  bands: Band[];
}

export const ASSESSMENT_CODES = [
  'term',
  'midterm',
  'final',
  'monthly_test',
  'class_test',
  'quiz',
  'practical',
  'project',
  'assignment',
] as const;
export type AssessmentCode = (typeof ASSESSMENT_CODES)[number];
export const ASSESSMENT_LABEL: Record<AssessmentCode, string> = {
  term: 'Term exam',
  midterm: 'Mid-term',
  final: 'Final',
  monthly_test: 'Monthly test',
  class_test: 'Class test',
  quiz: 'Quiz',
  practical: 'Practical',
  project: 'Project',
  assignment: 'Assignment',
};

export interface AssessmentType {
  id: string;
  name: string;
  code: AssessmentCode;
  default_weight: number | null;
  in_use: boolean;
}

export interface TypeInput {
  name: string;
  code: AssessmentCode;
  default_weight: number | null;
}

export interface ClassSubject {
  subject_id: string;
  name: string;
  code: string;
  assessment_mode: 'marks' | 'grade';
  max_marks: number;
  pass_marks: number;
}

export interface IdName {
  id: string;
  name: string;
}

export interface LookupClass extends IdName {
  sections: IdName[];
  subjects: ClassSubject[];
}

export interface Lookups {
  terms: { id: string; name: string; start_date: string | null; end_date: string | null }[];
  classes: LookupClass[];
  staff: { id: string; full_name: string; employee_code: string }[];
  rooms: { id: string; name: string; code: string; capacity: number | null }[];
  grading_scales: GradingScale[];
  assessment_types: AssessmentType[];
}

export type ExamStatus =
  'draft' | 'scheduled' | 'ongoing' | 'marks_entry' | 'computed' | 'published' | 'locked';

export interface ExamSummary {
  id: string;
  name: string;
  status: ExamStatus;
  start_date: string | null;
  end_date: string | null;
  term_id: string | null;
  term_name: string;
  assessment_type_id: string;
  assessment_type_name: string;
  assessment_type_code: AssessmentCode;
  grading_scale_id: string;
  grading_scale_name: string;
  block_defaulters: boolean;
  /** Marks entry deadline (E2); reminders and overdue flags use it. */
  marks_due_on: string | null;
  classes: number;
  papers: number;
  updated_at: string;
  /** When families were first sent the date sheet (E3). */
  date_sheet_published_at?: string | null;
  /** E5: regular, supplementary or improvement; re-exams name their parent and count candidates. */
  kind?: ExamKind;
  parent_exam_id?: string | null;
  candidates?: number;
}

export interface Component {
  code: string;
  name: string;
  max: number;
}

export interface Invigilator {
  employee_id: string;
  full_name: string;
  room_id: string | null;
}

export interface Paper {
  id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  assessment_mode: 'marks' | 'grade';
  date: string | null;
  start_time: string;
  end_time: string;
  room_id: string | null;
  room_name: string;
  max_marks: number;
  pass_marks: number;
  components: Component[];
  has_marks: boolean;
  invigilators: Invigilator[];
}

export type SheetStatus = 'draft' | 'submitted' | 'approved';

export interface SheetProgress {
  exam_id: string;
  exam_name: string;
  exam_status: ExamStatus;
  paper_id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  date: string | null;
  section_id: string;
  section_name: string;
  teacher_id: string | null;
  teacher_name: string;
  status: SheetStatus;
  students: number;
  entered: number;
  marks_due_on: string | null;
  /** Still a draft after the deadline. */
  overdue: boolean;
  /** Submitted after the deadline. */
  submitted_late: boolean;
  unlock_requested: boolean;
  unlock_reason: string;
}

export interface ExamDetail extends ExamSummary {
  branch_id: string;
  academic_year_id: string;
  academic_year_name: string;
  year_closed: boolean;
  class_list: IdName[];
  paper_list: Paper[];
  sheets: SheetProgress[];
  transitions: ExamStatus[];
  sessions: Session[];
  parent_name?: string;
  reexams?: ReexamLink[];
}

export interface ExamInput {
  branch_id?: string;
  academic_year_id?: string;
  term_id: string | null;
  assessment_type_id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  grading_scale_id: string | null;
  block_defaulters: boolean;
  marks_due_on?: string | null;
  sessions?: Session[];
  class_ids: string[];
  with_papers?: boolean;
  kind?: ExamKind;
  parent_exam_id?: string | null;
}

export interface PaperInput {
  class_id: string;
  subject_id: string;
  date: string | null;
  start_time: string;
  end_time: string;
  room_id: string | null;
  max_marks: number;
  pass_marks: number;
  components: Component[];
  invigilators: { employee_id: string; room_id: string | null }[];
}

export interface StudentMark {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  enrollment_status: string;
  entered: boolean;
  marks_obtained: number | null;
  component_marks: Record<string, number> | null;
  grade: string;
  percentage: number | null;
  passed: boolean | null;
  is_absent: boolean;
  is_exempt: boolean;
  /** Why an absent student missed the paper; '' when not absent. */
  absence_reason: AbsenceReason | '';
  remarks: string;
  version: number;
}

export type AbsenceReason = 'absent' | 'medical' | 'leave';
export const ABSENCE_REASONS: { value: AbsenceReason; label: string }[] = [
  { value: 'absent', label: 'Absent' },
  { value: 'medical', label: 'Medical' },
  { value: 'leave', label: 'On leave' },
];

export interface SheetSummary {
  students: number;
  entered: number;
  absent: number;
  exempt: number;
  passed: number;
  failed: number;
  average: number | null;
  highest: number | null;
  lowest: number | null;
}

export type EditBlock =
  | ''
  | 'marks_closed'
  | 'sheet_submitted'
  | 'sheet_approved'
  | 'academic_year_closed'
  | 'not_your_section';

export interface MarkSheet {
  exam: { id: string; name: string; status: ExamStatus };
  paper: {
    id: string;
    class_id: string;
    class_name: string;
    subject_id: string;
    subject_name: string;
    assessment_mode: 'marks' | 'grade';
    date: string | null;
    max_marks: number;
    pass_marks: number;
    components: Component[];
  };
  section: IdName;
  status: SheetStatus;
  submitted_at: string | null;
  submitted_by_name: string;
  approved_at: string | null;
  approved_by_name: string;
  returned_reason: string;
  editable: boolean;
  edit_block: EditBlock;
  can_submit: boolean;
  can_approve: boolean;
  can_moderate: boolean;
  can_request_unlock: boolean;
  marks_due_on: string | null;
  overdue: boolean;
  submitted_late: boolean;
  /** An open request to reopen the sheet. */
  unlock: { requested_at: string; requested_by_name: string; reason: string } | null;
  /** Note on the last declined request. */
  unlock_declined: string;
  grades: Band[];
  students: StudentMark[];
  summary: SheetSummary;
}

export interface MarkEntry {
  enrollment_id: string;
  marks_obtained?: number | null;
  component_marks?: Record<string, number> | null;
  grade?: string;
  is_absent: boolean;
  is_exempt: boolean;
  absence_reason?: AbsenceReason;
  remarks?: string;
}

export const EXAM_STATUS: Record<ExamStatus, { label: string; tone: BadgeTone; hint: string }> = {
  draft: { label: 'Draft', tone: 'neutral', hint: 'Set up classes and the date sheet.' },
  scheduled: {
    label: 'Scheduled',
    tone: 'info',
    hint: 'The date sheet is final; students can see it.',
  },
  ongoing: {
    label: 'In progress',
    tone: 'primary',
    hint: 'Papers are being sat; marks can be entered.',
  },
  marks_entry: { label: 'Marks entry', tone: 'warning', hint: 'Teachers enter and submit marks.' },
  computed: { label: 'Computed', tone: 'info', hint: 'Results are worked out.' },
  published: { label: 'Published', tone: 'success', hint: 'Results are out to parents.' },
  locked: { label: 'Locked', tone: 'neutral', hint: 'Nothing can change.' },
};

/** The steps shown on an exam's progress stepper. */
export const EXAM_FLOW: ExamStatus[] = ['draft', 'scheduled', 'ongoing', 'marks_entry'];

export const SHEET_STATUS: Record<SheetStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  submitted: { label: 'Submitted', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
};

export const EDIT_BLOCK_TEXT: Record<Exclude<EditBlock, ''>, string> = {
  marks_closed: 'Marks entry isn’t open for this exam yet.',
  sheet_submitted:
    'Submitted for approval. Ask an approver to return it if something needs fixing.',
  sheet_approved: 'Approved and locked. An approver can return it to draft.',
  academic_year_closed: 'This academic year is closed.',
  not_your_section:
    'You can view these marks; only the subject teacher or an approver can change them.',
};

/** Friendly messages for backend error codes. */
export const EXAM_ERRORS: Record<string, string> = {
  name_taken: 'That name is already in use.',
  scale_in_use: 'Exams use this grading scale.',
  scale_default: 'Make another scale the default first.',
  type_in_use: 'Exams use this assessment type.',
  exam_has_marks: 'Marks have been entered for this exam.',
  class_has_marks: 'Marks have been entered for a class you removed.',
  marks_closed: 'Marks entry isn’t open for this exam.',
  sheet_submitted: 'This mark sheet has been submitted.',
  sheet_approved: 'This mark sheet is approved and locked.',
  not_your_section: 'You can only enter marks for the sections and subjects you teach.',
  date_sheet_incomplete: 'Give every paper a date first.',
  no_papers: 'Add papers to the date sheet first.',
  invalid_transition: 'The exam can’t move to that stage from here.',
  marks_incomplete: 'Some students have no marks yet.',
  not_submitted: 'Only submitted mark sheets can be approved.',
  academic_year_closed: 'This academic year is closed.',
  date_sheet_locked: 'Results are out; the date sheet can’t change.',
};

/** Whether n has at most two decimals. */
const twoDp = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

/** Rounds to hundredths (marks keep two decimals). */
export const cents = (n: number) => Math.round(n * 100);

/** marks / max as a percentage, rounded half up to two decimals (matches the server). */
export function percent(marks: number, max: number): number {
  if (max <= 0) return 0;
  return Math.floor((cents(marks) * 10000 + Math.floor(cents(max) / 2)) / cents(max)) / 100;
}

export function gradeFor(bands: Band[], pct: number): Band | undefined {
  return bands.find((b) => pct >= b.min_percent && pct <= b.max_percent);
}

/** Bands sorted highest first. */
export const sortBands = (bands: Band[]) =>
  [...bands].sort((a, b) => b.min_percent - a.min_percent);

/** Client-side check of a scale's bands (the server re-checks). */
export function bandErrors(type: ScaleType, bands: Band[]): string[] {
  const errs: string[] = [];
  if (!bands.length) return ['Add at least one grade.'];
  const seen = new Set<string>();
  for (const b of bands) {
    const g = b.grade.trim();
    if (!g) errs.push('Every band needs a grade.');
    else if (seen.has(g.toLowerCase())) errs.push(`Grade ${g} appears twice.`);
    seen.add(g.toLowerCase());
    if (b.min_percent < 0 || b.max_percent > 100 || b.min_percent > b.max_percent) {
      errs.push(`${g || 'A band'}: the range must be within 0–100 and min ≤ max.`);
    }
    if (type === 'gpa' && b.grade_point == null) errs.push(`${g || 'A band'} needs a grade point.`);
  }
  if (errs.length) return errs;
  if (bands.every((b) => b.is_fail)) return ['At least one grade must be a pass.'];
  const s = [...bands].sort((a, b) => a.min_percent - b.min_percent);
  if (s[0].min_percent !== 0) errs.push('The lowest grade must start at 0%.');
  if (s.at(-1)!.max_percent !== 100) errs.push('The highest grade must reach 100%.');
  for (let i = 1; i < s.length; i++) {
    const prev = cents(s[i - 1].max_percent);
    const cur = cents(s[i].min_percent);
    if (cur <= prev) errs.push(`${s[i - 1].grade} and ${s[i].grade} overlap.`);
    else if (cur > prev + 1) {
      errs.push(`No grade covers ${(prev + 1) / 100}%–${(cur - 1) / 100}%.`);
    }
  }
  return errs;
}

/** Problems with a paper's marks setup. */
export function paperErrors(
  p: Pick<
    PaperInput,
    'max_marks' | 'pass_marks' | 'components' | 'start_time' | 'end_time' | 'date'
  >,
): string[] {
  const errs: string[] = [];
  if (!(p.max_marks > 0)) errs.push('Maximum marks must be above 0.');
  if (p.pass_marks < 0 || p.pass_marks > p.max_marks)
    errs.push('Pass marks can’t exceed the maximum.');
  if (p.components.length === 1) errs.push('Use two or more components, or none.');
  if (p.components.length > 1) {
    const sum = p.components.reduce((s, c) => s + cents(c.max), 0);
    if (p.components.some((c) => !c.code.trim() || !c.name.trim()))
      errs.push('Name every component.');
    if (new Set(p.components.map((c) => c.code.trim())).size !== p.components.length) {
      errs.push('Component codes must be unique.');
    }
    if (sum !== cents(p.max_marks)) {
      errs.push(`Components add up to ${sum / 100}; the paper is out of ${p.max_marks}.`);
    }
  }
  if (!!p.start_time !== !!p.end_time) errs.push('Give both a start and an end time, or neither.');
  else if (p.start_time && p.end_time <= p.start_time)
    errs.push('The paper must end after it starts.');
  if (p.start_time && !p.date) errs.push('Give the paper a date before its time.');
  return errs;
}

/** Checks one grid row; returns a message or null. */
export function entryError(
  sheet: Pick<MarkSheet, 'paper' | 'grades'>,
  e: MarkEntry,
): string | null {
  if (e.is_absent && e.is_exempt) return 'Absent or exempt, not both.';
  if (e.is_absent || e.is_exempt) return null;
  const p = sheet.paper;
  if (p.assessment_mode === 'grade') {
    if (e.grade && !sheet.grades.some((b) => b.grade === e.grade))
      return 'Pick a grade from the scale.';
    return null;
  }
  if (p.components.length && e.component_marks) {
    for (const c of p.components) {
      const v = e.component_marks[c.code];
      if (v == null) continue;
      if (v < 0 || v > c.max) return `${c.name} is out of ${c.max}.`;
      if (!twoDp(v)) return 'Use at most two decimals.';
    }
    const filled = p.components.filter((c) => e.component_marks![c.code] != null).length;
    if (filled && filled < p.components.length) return 'Enter every component.';
    return null;
  }
  const m = e.marks_obtained;
  if (m == null) return null;
  if (m < 0 || m > p.max_marks) return `Marks run from 0 to ${p.max_marks}.`;
  if (!twoDp(m)) return 'Use at most two decimals.';
  return null;
}

/** An entry's total (components summed). */
export function entryTotal(sheet: Pick<MarkSheet, 'paper'>, e: MarkEntry): number | null {
  if (sheet.paper.components.length && e.component_marks) {
    const vals = sheet.paper.components.map((c) => e.component_marks![c.code]);
    if (vals.some((v) => v == null)) return null;
    return vals.reduce((s, v) => s + cents(v!), 0) / 100;
  }
  return e.marks_obtained ?? null;
}

/** Whether a row has a result (mark, grade, or absent/exempt). */
export function entryComplete(sheet: Pick<MarkSheet, 'paper'>, e: MarkEntry): boolean {
  if (e.is_absent || e.is_exempt) return true;
  if (sheet.paper.assessment_mode === 'grade') return !!e.grade;
  return entryTotal(sheet, e) != null;
}

export function toEntry(s: StudentMark): MarkEntry {
  return {
    enrollment_id: s.enrollment_id,
    marks_obtained: s.marks_obtained,
    component_marks: s.component_marks ? { ...s.component_marks } : null,
    grade: s.entered ? s.grade : '',
    is_absent: s.is_absent,
    is_exempt: s.is_exempt,
    remarks: s.remarks,
  };
}

/** Whether two entries carry the same values. */
export function sameEntry(a: MarkEntry, b: MarkEntry): boolean {
  const comps = (e: MarkEntry) => JSON.stringify(Object.entries(e.component_marks ?? {}).sort());
  return (
    (a.marks_obtained ?? null) === (b.marks_obtained ?? null) &&
    comps(a) === comps(b) &&
    (a.grade ?? '') === (b.grade ?? '') &&
    a.is_absent === b.is_absent &&
    a.is_exempt === b.is_exempt &&
    (a.absence_reason ?? '') === (b.absence_reason ?? '') &&
    (a.remarks ?? '').trim() === (b.remarks ?? '').trim()
  );
}

/** Sheets grouped as class → section → subject for the progress matrix. */
export function sheetMatrix(sheets: SheetProgress[]): {
  subjects: { id: string; name: string }[];
  rows: { key: string; label: string; cells: Record<string, SheetProgress> }[];
} {
  const subjects = new Map<string, string>();
  const rows = new Map<
    string,
    { key: string; label: string; cells: Record<string, SheetProgress> }
  >();
  for (const s of sheets) {
    subjects.set(s.subject_id, s.subject_name);
    const key = s.section_id;
    if (!rows.has(key))
      rows.set(key, { key, label: `${s.class_name} · ${s.section_name}`, cells: {} });
    rows.get(key)!.cells[s.subject_id] = s;
  }
  return {
    subjects: [...subjects].map(([id, name]) => ({ id, name })),
    rows: [...rows.values()],
  };
}

export function sheetCounts(sheets: SheetProgress[]): Record<SheetStatus, number> {
  const out: Record<SheetStatus, number> = { draft: 0, submitted: 0, approved: 0 };
  for (const s of sheets) out[s.status]++;
  return out;
}

/**
 * Dates the undated papers of an exam: one subject per school day (Mon–Fri) from `start` to `end`, the same subject on
 * the same day for every class, spread evenly over the window. When there are more subjects than days, some days hold
 * two or more papers in back-to-back slots (09:00–11:00, 11:30–13:30, …). Papers that already have a date keep it. Returns the updated list.
 */
export function autoFillDates(papers: PaperInput[], start: string, end: string): PaperInput[] {
  const days: string[] = [];
  for (
    let d = new Date(start + 'T00:00:00Z');
    d <= new Date(end + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) days.push(d.toISOString().slice(0, 10));
  }
  if (!days.length) return papers;
  const subjects = [...new Set(papers.filter((p) => !p.date).map((p) => p.subject_id))];
  const time = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const used = new Map<number, number>();
  const slot = new Map(
    subjects.map((id, i) => {
      const day = Math.floor((i * days.length) / subjects.length);
      const k = used.get(day) ?? 0;
      used.set(day, k + 1);
      return [id, { date: days[day], start: time(540 + k * 150), end: time(660 + k * 150) }];
    }),
  );
  return papers.map((p) => {
    const s = p.date ? undefined : slot.get(p.subject_id);
    return s
      ? { ...p, date: s.date, start_time: p.start_time || s.start, end_time: p.end_time || s.end }
      : p;
  });
}

// ── Mark entry controls (E2, D095) ──

export type ModerationMethod = 'add' | 'scale';

export interface ModerationInput {
  section_id: string | null;
  component: string;
  method: ModerationMethod;
  value: number;
  cap: number | null;
  only_below: number | null;
  reason: string;
}

export interface Moderation extends Omit<ModerationInput, 'section_id'> {
  id: string;
  section_id: string | null;
  section_name: string;
  affected: number;
  applied_by_name: string;
  created_at: string;
  undone_at: string | null;
}

export interface ModerationResult {
  affected: number;
  unchanged: number;
  changes: { mark_id: string; from: number; to: number }[];
  moderations: Moderation[];
}

export interface ImportPreview {
  records: MarkEntry[];
  problems: { row: number; message: string }[];
  matched: number;
  blank: number;
  unmatched: number;
  columns: string[];
}

/** One line describing a moderation ("+3 marks below 40, capped at 40"). */
export function moderationLabel(
  m: Pick<Moderation, 'method' | 'value' | 'cap' | 'only_below' | 'component'>,
  parts?: Component[],
): string {
  const part = m.component
    ? `${parts?.find((c) => c.code === m.component)?.name ?? m.component}: `
    : '';
  const what =
    m.method === 'add'
      ? `${m.value > 0 ? '+' : ''}${m.value} ${Math.abs(m.value) === 1 ? 'mark' : 'marks'}`
      : `×${m.value} (${m.value >= 1 ? '+' : ''}${Math.round((m.value - 1) * 100)}%)`;
  const below = m.only_below != null ? ` for marks below ${m.only_below}` : '';
  const cap = m.cap != null ? `, capped at ${m.cap}` : '';
  return part + what + below + cap;
}

/** Client-side copy of the API's moderation checks. */
export function moderationErrors(
  m: ModerationInput,
  max: number,
  parts: Component[],
  graded: boolean,
): Partial<Record<keyof ModerationInput, string>> {
  const e: Partial<Record<keyof ModerationInput, string>> = {};
  if (!m.reason.trim()) e.reason = 'Say why the marks are being moderated.';
  if (graded) {
    e.method = 'Graded subjects have no marks to moderate.';
    return e;
  }
  let top = max;
  if (parts.length && !m.component) e.component = 'Pick the part of the paper to moderate.';
  if (m.component) top = parts.find((c) => c.code === m.component)?.max ?? max;
  if (m.method === 'add') {
    if (!m.value || Math.abs(m.value) > top || Math.round(m.value * 100) !== m.value * 100)
      e.value = `Add between -${top} and ${top} marks (not 0, at most two decimals).`;
  } else if (!(m.value >= 0.5 && m.value <= 2) || m.value === 1)
    e.value = 'Scale by a factor from 0.5 to 2.';
  if (m.cap != null && !(m.cap >= 0 && m.cap <= top))
    e.cap = `The cap must be between 0 and ${top}.`;
  if (m.only_below != null && !(m.only_below > 0 && m.only_below <= top))
    e.only_below = `Enter a mark up to ${top}.`;
  return e;
}

/** Applies an import preview onto a sheet's entries (imported rows replace what is in the grid). */
export function mergeImport(
  current: Record<string, MarkEntry>,
  records: MarkEntry[],
): Record<string, MarkEntry> {
  const out = { ...current };
  for (const r of records) out[r.enrollment_id] = { ...r };
  return out;
}

/** Sheets grouped by teacher, most behind first (for the progress board). */
export function sheetsByTeacher(
  sheets: SheetProgress[],
): { teacher: string; total: number; done: number; overdue: number; sheets: SheetProgress[] }[] {
  const map = new Map<string, SheetProgress[]>();
  for (const s of sheets) {
    const k = s.teacher_name || 'No teacher assigned';
    map.set(k, [...(map.get(k) ?? []), s]);
  }
  return [...map]
    .map(([teacher, list]) => ({
      teacher,
      total: list.length,
      done: list.filter((s) => s.status !== 'draft').length,
      overdue: list.filter((s) => s.overdue).length,
      sheets: list,
    }))
    .sort(
      (a, b) =>
        b.overdue - a.overdue ||
        a.done / a.total - b.done / b.total ||
        a.teacher.localeCompare(b.teacher),
    );
}

/** Splits CSV text into rows (quotes, doubled quotes, commas or semicolons, CRLF). */
export function csvRows(text: string): string[][] {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const norm = (h: string) =>
  h
    .toLowerCase()
    .replace(/[._/-]/g, ' ')
    .replace(/#/g, 'no')
    .replace(/\s+/g, ' ')
    .trim();

/** The API's mark-file rules on the client (demo mode): match by admission no, then roll no. */
export function parseMarkCsv(text: string, sheet: MarkSheet): ImportPreview {
  const out: ImportPreview = {
    records: [],
    problems: [],
    matched: 0,
    blank: 0,
    unmatched: 0,
    columns: [],
  };
  const rows = csvRows(text);
  if (rows.length < 2) {
    out.problems.push({ row: 1, message: 'The file has a header row but no students.' });
    return out;
  }
  const parts = sheet.paper.components;
  const graded = sheet.paper.assessment_mode === 'grade';
  const col: Record<string, number> = {};
  out.columns = rows[0].map((h, i) => {
    const n = norm(h);
    let kind = 'ignored';
    if (['admission no', 'admission number', 'adm no', 'admission', 'gr no'].includes(n))
      kind = 'admission_no';
    else if (['roll no', 'roll', 'roll number'].includes(n)) kind = 'roll_no';
    else if (n === 'grade' && graded) kind = 'grade';
    else if (['remarks', 'remark', 'comment', 'comments'].includes(n)) kind = 'remarks';
    else if (
      !graded &&
      !parts.length &&
      (['marks', 'marks obtained', 'total', 'score'].includes(n) || n.startsWith('marks '))
    )
      kind = 'marks';
    else if (!graded && parts.length) {
      const c = parts.find(
        (c) => n === c.code.toLowerCase() || n === norm(c.name) || n.startsWith(norm(c.name) + ' '),
      );
      if (c) kind = `c:${c.code}`;
    }
    if (kind !== 'ignored' && kind in col) kind = 'ignored';
    if (kind !== 'ignored') col[kind] = i;
    return kind;
  });
  if (!('admission_no' in col) && !('roll_no' in col)) {
    out.problems.push({
      row: 1,
      message: 'Add an "Admission no" or "Roll no" column so students can be matched.',
    });
    return out;
  }
  const needed = graded ? ['grade'] : parts.length ? parts.map((c) => `c:${c.code}`) : ['marks'];
  if (!needed.some((k) => k in col)) {
    out.problems.push({
      row: 1,
      message: 'Add a column for the marks (or each part, or the grade).',
    });
    return out;
  }
  const cell = (r: string[], k: string) => (k in col ? (r[col[k]] ?? '').trim() : '');
  const seen = new Map<string, number>();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    if (r.every((v) => !v.trim())) return;
    const adm = cell(r, 'admission_no').toLowerCase();
    const roll = cell(r, 'roll_no').replace(/\.0$/, '').replace(/^0+/, '');
    const st =
      (adm && sheet.students.find((s) => s.admission_no.toLowerCase() === adm)) ||
      (roll && sheet.students.find((s) => s.roll_no.replace(/^0+/, '') === roll)) ||
      null;
    if (!st) {
      out.unmatched++;
      out.problems.push({
        row: line,
        message: 'No student on this sheet has that admission or roll number.',
      });
      return;
    }
    if (seen.has(st.enrollment_id)) {
      out.problems.push({
        row: line,
        message: `Same student as row ${seen.get(st.enrollment_id)}; this row was skipped.`,
      });
      return;
    }
    seen.set(st.enrollment_id, line);
    const e: MarkEntry = {
      enrollment_id: st.enrollment_id,
      is_absent: false,
      is_exempt: false,
      remarks: cell(r, 'remarks'),
    };
    for (const k of needed) {
      const code = cell(r, k).toUpperCase();
      if (['A', 'AB', 'ABS', 'ABSENT'].includes(code))
        Object.assign(e, { is_absent: true, absence_reason: 'absent' });
      else if (['M', 'MED', 'MEDICAL'].includes(code))
        Object.assign(e, { is_absent: true, absence_reason: 'medical' });
      else if (['L', 'LEAVE'].includes(code))
        Object.assign(e, { is_absent: true, absence_reason: 'leave' });
      else if (['E', 'EX', 'EXEMPT'].includes(code)) e.is_exempt = true;
    }
    let problem: string | null = null;
    const num = (v: string) => {
      const n = Number(v.replace(',', '.'));
      return v !== '' && Number.isFinite(n) && n >= 0 && Math.round(n * 100) === n * 100 ? n : null;
    };
    if (!e.is_absent && !e.is_exempt) {
      if (graded) e.grade = cell(r, 'grade');
      else if (parts.length) {
        const comps: Record<string, number> = {};
        for (const c of parts) {
          const v = cell(r, `c:${c.code}`);
          if (!v) continue;
          const n = num(v);
          if (n == null) {
            problem = `${c.name}: "${v}" isn't a number (use A for absent, E for exempt).`;
            break;
          }
          comps[c.code] = n;
        }
        if (Object.keys(comps).length) e.component_marks = comps;
      } else {
        const v = cell(r, 'marks');
        if (v) {
          const n = num(v);
          if (n == null) problem = `"${v}" isn't a number (use A for absent, E for exempt).`;
          else e.marks_obtained = n;
        }
      }
    }
    problem ??= entryError(sheet, e);
    if (problem) {
      out.problems.push({ row: line, message: problem });
      return;
    }
    const blank =
      !e.is_absent &&
      !e.is_exempt &&
      e.marks_obtained == null &&
      !e.component_marks &&
      !e.grade &&
      !e.remarks;
    if (blank) {
      out.blank++;
      return;
    }
    out.matched++;
    out.records.push(e);
  });
  return out;
}

/** The sheet's roster as a CSV template (demo mode builds it in the browser). */
export function markTemplateCsv(sheet: MarkSheet): string {
  const parts = sheet.paper.components;
  const graded = sheet.paper.assessment_mode === 'grade';
  const head = [
    'Roll no',
    'Admission no',
    'Student',
    ...(graded
      ? ['Grade']
      : parts.length
        ? parts.map((c) => `${c.name} (out of ${c.max})`)
        : [`Marks (out of ${sheet.paper.max_marks})`]),
    'Remarks',
  ];
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = sheet.students.map((s) => {
    const flag = s.is_absent
      ? (({ medical: 'M', leave: 'L' } as Record<string, string>)[s.absence_reason] ?? 'A')
      : s.is_exempt
        ? 'E'
        : '';
    const vals = graded
      ? [flag || s.grade]
      : parts.length
        ? parts.map(
            (c) =>
              flag ||
              (s.component_marks?.[c.code] != null ? String(s.component_marks[c.code]) : ''),
          )
        : [flag || (s.marks_obtained != null ? String(s.marks_obtained) : '')];
    return [s.roll_no, s.admission_no, s.full_name, ...vals, s.remarks].map(q).join(',');
  });
  return '﻿' + [head.map(q).join(','), ...lines].join('\r\n') + '\r\n';
}
