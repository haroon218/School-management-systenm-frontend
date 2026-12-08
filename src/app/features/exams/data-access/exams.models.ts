/** Mirrors the backend M10 exams API (`/exams/*`, 2.3). Marks are JSON numbers with at most two decimals. */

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
  classes: number;
  papers: number;
  updated_at: string;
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
  teacher_name: string;
  status: SheetStatus;
  students: number;
  entered: number;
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
  class_ids: string[];
  with_papers?: boolean;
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
