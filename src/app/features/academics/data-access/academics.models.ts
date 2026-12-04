/** M03 Academic structure: classes, sections, subjects, curriculum, teacher assignments. */

export interface ClassLevel {
  id: string;
  name: string;
  sort: number;
}

export interface SchoolClass {
  id: string;
  branch_id: string;
  class_level_id: string | null;
  level_name?: string;
  name: string;
  code: string;
  sort: number;
}

export interface ClassInput {
  branch_id: string;
  class_level_id: string | null;
  name: string;
  code: string;
  sort: number;
}

export interface Section {
  id: string;
  class_id: string;
  class_name: string;
  branch_id: string;
  academic_year_id: string;
  name: string;
  capacity: number | null;
  class_teacher_id: string | null;
  room_id: string | null;
  room_code?: string;
}

export interface SectionInput {
  class_id: string;
  academic_year_id: string;
  name: string;
  capacity: number | null;
  room_id: string | null;
}

export type SubjectType = 'core' | 'elective' | 'co_scholastic';
export type AssessmentMode = 'marks' | 'grade';

export interface Subject {
  id: string;
  name: string;
  code: string;
  type: SubjectType;
  assessment_mode: AssessmentMode;
  color: string | null;
}

export type SubjectInput = Omit<Subject, 'id'>;

export const SUBJECT_TYPES: { value: SubjectType; label: string }[] = [
  { value: 'core', label: 'Core' },
  { value: 'elective', label: 'Elective' },
  { value: 'co_scholastic', label: 'Co-scholastic' },
];

export const ASSESSMENT_MODES: { value: AssessmentMode; label: string }[] = [
  { value: 'marks', label: 'Marks' },
  { value: 'grade', label: 'Grade only' },
];

/** Subject colour swatches: the stored value is a tone name, rendered with token classes. */
export const SUBJECT_COLORS: Record<string, string> = {
  primary: 'bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-surface-3 text-fg-muted',
};

export function subjectTone(color: string | null | undefined): string {
  return SUBJECT_COLORS[color ?? ''] ?? SUBJECT_COLORS['neutral'];
}

export interface ElectiveGroup {
  id: string;
  name: string;
  min_choices: number;
  max_choices: number;
}

export interface ClassSubject {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  subject_type: SubjectType;
  periods_per_week: number | null;
  max_marks: number | null;
  pass_marks: number | null;
  is_optional: boolean;
  elective_group_id: string | null;
  sort: number;
}

export interface Curriculum {
  class_id: string;
  academic_year_id: string;
  elective_groups: ElectiveGroup[];
  subjects: ClassSubject[];
}

export interface CurriculumInput {
  academic_year_id: string;
  elective_groups: { name: string; min_choices: number; max_choices: number }[];
  subjects: {
    subject_id: string;
    periods_per_week: number | null;
    max_marks: number | null;
    pass_marks: number | null;
    is_optional: boolean;
    elective_group: string | null;
  }[];
}

export interface CloneResult {
  sections: number;
  elective_groups: number;
  class_subjects: number;
}

export interface Assignment {
  id: string;
  academic_year_id: string;
  section_id: string;
  section_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  employee_id: string;
  employee_name: string;
  role: 'primary' | 'assistant';
}

export interface Teacher {
  id: string;
  branch_id: string;
  employee_code: string;
  full_name: string;
  designation_name?: string;
}

export interface RoomOption {
  id: string;
  name: string;
  code: string;
  capacity: number | null;
}

/** Messages for the conflict/rule codes the academics endpoints return. */
export const ACADEMICS_ERRORS: Record<string, string> = {
  year_closed: 'This academic year is closed and can’t be changed.',
  class_in_use: 'This class has sections. Delete them first.',
  section_in_use: 'This section has students or records and can’t be deleted.',
  subject_in_use: 'This subject is in a class curriculum. Remove it there first.',
  class_subject_in_use: 'A removed subject already has marks, timetable or attendance records.',
  elective_group_in_use: 'A removed elective group already has student choices.',
  target_not_empty: 'This year already has sections, so there’s nothing to clone into.',
  same_year: 'Pick a different year to copy from.',
  subject_not_in_class: 'Add this subject to the class curriculum first.',
  not_teaching_staff: 'This employee isn’t marked as teaching staff.',
  employee_inactive: 'This employee no longer works here.',
  employee_branch_mismatch: 'This employee works at another branch.',
};

/**
 * Reads marks typed into the curriculum grid. Empty → null; otherwise a number 0–1000 with up to 2 decimals
 * (the backend stores numeric(6,2)). Returns undefined for invalid text.
 */
export function parseMarks(text: string): number | null | undefined {
  const s = text.trim();
  if (!s) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return undefined;
  const n = Number(s);
  return n <= 1000 ? n : undefined;
}

export interface CurriculumRow {
  subject_id: string;
  subject_name: string;
  subject_code: string;
  periods: string;
  max: string;
  pass: string;
  optional: boolean;
  group: string; // elective group name, '' = none
}

export interface GroupRow {
  name: string;
  min: number;
  max: number;
}

/** Validates the curriculum editor; returns one message per problem (empty = valid). */
export function checkCurriculum(rows: CurriculumRow[], groups: GroupRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const periods = r.periods.trim();
    if (periods && (!/^\d{1,2}$/.test(periods) || Number(periods) > 60))
      out.push(`${r.subject_name}: periods per week must be 0–60.`);
    const max = parseMarks(r.max);
    const pass = parseMarks(r.pass);
    if (max === undefined || pass === undefined) {
      out.push(`${r.subject_name}: marks must be numbers up to 1000 (2 decimals).`);
      continue;
    }
    if (pass !== null && max === null)
      out.push(`${r.subject_name}: set max marks before pass marks.`);
    if (pass !== null && max !== null && pass > max)
      out.push(`${r.subject_name}: pass marks can’t exceed max marks.`);
    if (max === 0) out.push(`${r.subject_name}: max marks must be above 0.`);
  }
  const names = groups.map((g) => g.name.trim().toLowerCase());
  if (names.some((n) => !n)) out.push('Every elective group needs a name.');
  if (new Set(names).size !== names.length) out.push('Two elective groups share a name.');
  for (const g of groups) {
    if (g.max < 1 || g.min < 0 || g.min > g.max)
      out.push(`${g.name || 'Group'}: choose between min and max (min ≤ max, max ≥ 1).`);
    const members = rows.filter((r) => r.group === g.name).length;
    if (g.name && members && g.max > members)
      out.push(`${g.name}: max choices (${g.max}) is more than its ${members} subject(s).`);
  }
  return out;
}

/** The PUT body for a class curriculum from the editor rows. */
export function toCurriculumInput(
  yearId: string,
  rows: CurriculumRow[],
  groups: GroupRow[],
): CurriculumInput {
  const used = new Set(rows.map((r) => r.group).filter(Boolean));
  return {
    academic_year_id: yearId,
    elective_groups: groups
      .filter((g) => used.has(g.name))
      .map((g) => ({ name: g.name.trim(), min_choices: g.min, max_choices: g.max })),
    subjects: rows.map((r) => ({
      subject_id: r.subject_id,
      periods_per_week: r.periods.trim() ? Number(r.periods) : null,
      max_marks: parseMarks(r.max) ?? null,
      pass_marks: parseMarks(r.pass) ?? null,
      is_optional: r.optional || !!r.group,
      elective_group: r.group ? r.group.trim() : null,
    })),
  };
}

/** Editor rows from a loaded curriculum. */
export function toRows(c: Curriculum): { rows: CurriculumRow[]; groups: GroupRow[] } {
  const groupName = new Map(c.elective_groups.map((g) => [g.id, g.name]));
  return {
    groups: c.elective_groups.map((g) => ({
      name: g.name,
      min: g.min_choices,
      max: g.max_choices,
    })),
    rows: [...c.subjects]
      .sort((a, b) => a.sort - b.sort)
      .map((s) => ({
        subject_id: s.subject_id,
        subject_name: s.subject_name,
        subject_code: s.subject_code,
        periods: s.periods_per_week === null ? '' : String(s.periods_per_week),
        max: s.max_marks === null ? '' : String(s.max_marks),
        pass: s.pass_marks === null ? '' : String(s.pass_marks),
        optional: s.is_optional,
        group: s.elective_group_id ? (groupName.get(s.elective_group_id) ?? '') : '',
      })),
  };
}

export interface TeacherLoad {
  employee_id: string;
  name: string;
  subjects: number;
  sections: number;
}

/** Per-teacher counts of subject assignments and distinct sections, busiest first. */
export function teacherLoad(list: Assignment[]): TeacherLoad[] {
  const m = new Map<string, { name: string; subjects: number; sections: Set<string> }>();
  for (const a of list) {
    const t = m.get(a.employee_id) ?? { name: a.employee_name, subjects: 0, sections: new Set() };
    t.subjects++;
    t.sections.add(a.section_id);
    m.set(a.employee_id, t);
  }
  return [...m.entries()]
    .map(([employee_id, t]) => ({
      employee_id,
      name: t.name,
      subjects: t.subjects,
      sections: t.sections.size,
    }))
    .sort((a, b) => b.subjects - a.subjects || a.name.localeCompare(b.name));
}

/** "Class 3" before "Class 10": by sort, then natural name order. */
export function byClassOrder<T extends { sort: number; name: string }>(a: T, b: T): number {
  return a.sort - b.sort || a.name.localeCompare(b.name, undefined, { numeric: true });
}
