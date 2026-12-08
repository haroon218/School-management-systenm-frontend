import type { AggKind } from './cumulative.models';
/** Mirrors the backend M10 results API (2.4, D036/D037): results, aggregations, report cards, co-scholastic grades. */

import type { BadgeTone } from '../../../shared/ui';
import type { CardLayout } from './cards.models';
import type { RecheckWindow } from './recheck.models';
import { type Band, gradeFor, type IdName, percent } from './exams.models';

export type ResultOutcome = 'pass' | 'fail' | 'compartment' | 'withheld';
export type SubjectStatus = 'sat' | 'absent' | 'exempt' | 'missing';
export type ResultAction = 'compute' | 'publish' | 'unpublish' | 'lock' | 'reopen';
export type AggregationStatus = 'draft' | 'computed' | 'published' | 'locked';

export interface ResultSubject {
  subject_id: string;
  subject_name: string;
  subject_code: string;
  mode: 'marks' | 'grade';
  status: SubjectStatus;
  obtained: number | null;
  max: number | null;
  pass_marks: number | null;
  percentage: number | null;
  grade: string;
  grade_point: number | null;
  is_pass: boolean;
  /** Grace marks added under the result rules (already in `obtained`). */
  grace?: number;
}

export interface StudentResult {
  id: string;
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_id: string;
  class_name: string;
  section_id: string | null;
  section_name: string;
  total_obtained: number;
  total_max: number;
  percentage: number;
  grade: string;
  gpa: number | null;
  result: ResultOutcome;
  failed_subjects: number;
  /** Grace marks given across subjects, and why the result came out as it did ("Grace: 2 marks in English."). */
  grace_total?: number;
  outcome_note?: string;
  section_rank: number | null;
  class_rank: number | null;
  attendance_percent: number | null;
  teacher_remarks: string;
  principal_remarks: string;
  published_at: string | null;
  subjects: ResultSubject[];
  /** When a guardian confirmed seeing the report card, and their note (E7). */
  acknowledged_at?: string | null;
  ack_comment?: string;
}

export interface ResultStats {
  students: number;
  passed: number;
  failed: number;
  compartment: number;
  withheld: number;
  pass_rate: number;
  average: number;
  highest: number;
  /** Report cards a guardian has acknowledged (E7). */
  acknowledged?: number;
}

export interface SubjectStat {
  subject_id: string;
  name: string;
  students: number;
  average: number;
  highest: number;
  pass_rate: number;
}

export interface SectionRef extends IdName {
  class_id: string;
}

export interface ResultSheet {
  source: 'exam' | 'aggregation';
  id: string;
  name: string;
  status: string;
  computed_at: string | null;
  published_at: string | null;
  stale: boolean;
  actions: ResultAction[];
  classes: IdName[];
  sections: SectionRef[];
  stats: ResultStats;
  subjects: SubjectStat[];
  results: StudentResult[];
  /** Printed on report cards; null = each result's publish date (E7). */
  report_issue_date?: string | null;
  /** The exam's recheck window (E9); null for combined results. */
  recheck?: RecheckWindow | null;
}

export interface RemarksInput {
  teacher_remarks?: string;
  principal_remarks?: string;
}

export interface AggComponent {
  exam_id: string;
  weight: number;
}

export interface Aggregation {
  id: string;
  name: string;
  class_ids: string[];
  components: AggComponent[];
  grading_scale_id: string;
  grading_scale_name: string;
  status: AggregationStatus;
  computed_at: string | null;
  published_at: string | null;
  updated_at: string;
  /** Printed on report cards; null = the publish date (E7). */
  report_issue_date?: string | null;
  /** What it stands for on transcripts (E10); 'other' when unset. */
  kind?: AggKind;
}

export interface AggExam {
  id: string;
  name: string;
  status: string;
  default_weight: number | null;
  class_ids: string[];
}

export interface AggregationList {
  items: Aggregation[];
  exams: AggExam[];
}

export interface AggregationInput {
  branch_id?: string;
  academic_year_id?: string;
  name: string;
  class_ids: string[];
  components: AggComponent[];
  grading_scale_id: string | null;
  kind?: AggKind;
}

export interface CoStudent {
  enrollment_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  grades: Record<string, string>;
}

export interface CoSheet {
  section_id: string;
  section_name: string;
  class_name: string;
  term_id: string | null;
  areas: string[];
  grades: string[];
  editable: boolean;
  students: CoStudent[];
}

export interface CoRecord {
  enrollment_id: string;
  grades: Record<string, string>;
}

export interface ReportCard {
  school: {
    name: string;
    motto: string;
    affiliation: string;
    branch: string;
    address: string;
    phone: string;
    email: string;
    principal_name: string;
  };
  title: string;
  academic_year_name: string;
  term_name: string;
  published: boolean;
  dob: string | null;
  guardian_name: string;
  class_teacher_name: string;
  result: StudentResult;
  columns: { exam_id: string; name: string; weight: number }[];
  component_scores: Record<string, (number | null)[]>;
  co_scholastic: { area: string; grade: string }[];
  achievements?: { title: string; level: string; position: string; achieved_on: string }[];
  /** What the card prints (E7); missing = the built-in layout. */
  layout?: CardLayout;
  /** The issue date, else the publish date. */
  issued_on?: string | null;
  grade_key?: { grade: string; min_percent: number; max_percent: number; remark: string }[];
}

export type Suggestion = 'promote' | 'graduate' | 'detain' | 'review';

export interface PromotionSuggestion {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_id: string;
  class_name: string;
  section_name: string;
  result: ResultOutcome;
  percentage: number;
  class_rank: number | null;
  suggestion: Suggestion;
  reason: string;
  next_class_id: string | null;
  next_class_name: string;
}

export const OUTCOME: Record<ResultOutcome, { label: string; tone: BadgeTone }> = {
  pass: { label: 'Pass', tone: 'success' },
  fail: { label: 'Fail', tone: 'danger' },
  compartment: { label: 'Compartment', tone: 'warning' },
  withheld: { label: 'Withheld', tone: 'neutral' },
};

export const SUGGESTION: Record<Suggestion, { label: string; tone: BadgeTone }> = {
  promote: { label: 'Promote', tone: 'success' },
  graduate: { label: 'Graduate', tone: 'primary' },
  detain: { label: 'Detain', tone: 'danger' },
  review: { label: 'Review', tone: 'warning' },
};

export const AGG_STATUS: Record<AggregationStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Not computed', tone: 'neutral' },
  computed: { label: 'Computed', tone: 'info' },
  published: { label: 'Published', tone: 'success' },
  locked: { label: 'Locked', tone: 'neutral' },
};

export const ACTION: Record<ResultAction, { label: string; confirm?: string; danger?: boolean }> = {
  compute: { label: 'Compute results' },
  publish: {
    label: 'Publish',
    confirm:
      'Parents and students will see these results. You can unpublish them until they’re locked.',
  },
  unpublish: { label: 'Unpublish', confirm: 'Results will be hidden from parents again.' },
  lock: {
    label: 'Lock',
    confirm: 'Locked results, remarks and marks can never change again.',
    danger: true,
  },
  reopen: {
    label: 'Reopen marks',
    confirm:
      'Marks entry opens again so mistakes can be fixed. The results stay, marked out of date, until you compute again.',
  },
};

export const RESULT_ERRORS: Record<string, string> = {
  sheets_pending: 'Some mark sheets aren’t approved yet.',
  not_computable: 'Results can be computed once the exam is in marks entry.',
  results_locked: 'These results are locked.',
  not_class_teacher: 'Only the section’s class teacher can do that.',
  principal_remarks: 'Principal remarks need permission to manage results.',
  aggregation_published: 'Unpublish the result before changing it.',
  component_not_computed: 'Compute the results of every exam in it first.',
  component_missing: 'An exam in this result was deleted; edit the result.',
  not_computed: 'Compute this result first.',
  no_results: 'Compute the results first.',
  pdf_unavailable: 'PDF downloads aren’t set up on this server — use Print instead.',
  name_taken: 'That name is already in use.',
};

/** 1 → "1st", 12 → "12th", 22 → "22nd". */
export function ordinal(n: number | null): string {
  if (n == null) return '—';
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

/** Weights must be positive and add up to 100; every class must sit one of the exams. */
export function aggregationErrors(
  input: Pick<AggregationInput, 'name' | 'class_ids' | 'components'>,
  exams: AggExam[],
): string[] {
  const errs: string[] = [];
  if (!input.name.trim()) errs.push('Name the result.');
  if (!input.class_ids.length) errs.push('Pick at least one class.');
  if (!input.components.length) errs.push('Add the exams to combine.');
  if (input.components.some((c) => !(c.weight > 0)))
    errs.push('Every exam needs a weight above 0.');
  const total = Math.round(input.components.reduce((s, c) => s + (c.weight || 0), 0) * 100) / 100;
  if (input.components.length && total !== 100)
    errs.push(`Weights must add up to 100 (now ${total}).`);
  const covered = new Set(
    input.components.flatMap((c) => exams.find((e) => e.id === c.exam_id)?.class_ids ?? []),
  );
  if (input.components.length && input.class_ids.some((c) => !covered.has(c)))
    errs.push('Every class must sit at least one of the exams.');
  return errs;
}

// ── Computation (mirrors the backend's calc.go, D036) ──

export interface CalcSubject {
  subject_id: string;
  subject_name: string;
  mode: 'marks' | 'grade';
  status: SubjectStatus;
  obtained: number;
  max: number;
  pass: number;
  grade: string;
}

export interface CalcStudent {
  enrollment_id: string;
  class_id: string;
  section_id: string | null;
  subjects: CalcSubject[];
  /** Weighted overall percentage of an aggregation; else total / max. */
  overall?: number;
  withheld?: boolean;
}

export interface CalcResult {
  enrollment_id: string;
  class_id: string;
  section_id: string | null;
  total_obtained: number;
  total_max: number;
  percentage: number;
  grade: string;
  gpa: number | null;
  result: ResultOutcome;
  failed_subjects: number;
  section_rank: number | null;
  class_rank: number | null;
  subjects: ResultSubject[];
}

/** Σ wᵢ·vᵢ / Σ wᵢ, rounded half up to two decimals. */
export function weighted(values: number[], weights: number[]): number {
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    num += Math.round(v * 100) * Math.round(weights[i] * 100);
    den += Math.round(weights[i] * 100);
  });
  if (!den) return 0;
  return Math.floor((num * 2 + den) / (den * 2)) / 100;
}

export function computeResults(
  students: CalcStudent[],
  bands: Band[],
  gpa: boolean,
  compartmentMax: number,
): CalcResult[] {
  const out = students.map((st): CalcResult => {
    let missing = !!st.withheld;
    let obtained = 0;
    let max = 0;
    let failed = 0;
    let points = 0;
    let counted = 0;
    const subjects = st.subjects.map((sj): ResultSubject => {
      const o: ResultSubject = {
        subject_id: sj.subject_id,
        subject_name: sj.subject_name,
        subject_code: '',
        mode: sj.mode,
        status: sj.status,
        obtained: null,
        max: sj.mode === 'marks' ? sj.max : null,
        pass_marks: null,
        percentage: null,
        grade: '',
        grade_point: null,
        is_pass: true,
      };
      if (sj.status === 'missing') missing = true;
      else if (sj.status === 'exempt') o.max = sj.mode === 'marks' ? sj.max : null;
      else if (sj.mode === 'grade') {
        o.grade = sj.grade;
        o.grade_point = bands.find((b) => b.grade === sj.grade)?.grade_point ?? null;
      } else {
        const got = sj.status === 'absent' ? 0 : sj.obtained;
        o.obtained = got;
        o.pass_marks = sj.pass;
        o.percentage = percent(got, sj.max);
        const b = gradeFor(bands, o.percentage);
        o.grade = b?.grade ?? '';
        o.grade_point = b?.grade_point ?? null;
        o.is_pass = sj.status === 'sat' && got >= sj.pass;
        if (!o.is_pass) failed++;
        obtained += got;
        max += sj.max;
        if (o.grade_point != null) points += Math.round(o.grade_point * 100);
        counted++;
      }
      return o;
    });
    let pct = max > 0 ? percent(obtained, max) : 0;
    if (st.overall != null) {
      pct = st.overall;
      obtained = st.overall;
      max = 100;
    }
    return {
      enrollment_id: st.enrollment_id,
      class_id: st.class_id,
      section_id: st.section_id,
      total_obtained: Math.round(obtained * 100) / 100,
      total_max: max,
      percentage: pct,
      grade: max > 0 ? (gradeFor(bands, pct)?.grade ?? '') : '',
      gpa: gpa && counted ? Math.floor((points * 2 + counted) / (counted * 2)) / 100 : null,
      result: missing
        ? 'withheld'
        : failed === 0
          ? 'pass'
          : failed <= compartmentMax
            ? 'compartment'
            : 'fail',
      failed_subjects: failed,
      section_rank: null,
      class_rank: null,
      subjects,
    };
  });
  const rank = (key: (r: CalcResult) => string | null, set: (r: CalcResult, n: number) => void) => {
    const groups = new Map<string, CalcResult[]>();
    for (const r of out) {
      const k = key(r);
      if (r.result === 'withheld' || r.total_max <= 0 || !k) continue;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => b.percentage - a.percentage);
      let pos = 0;
      list.forEach((r, n) => {
        if (n === 0 || list[n - 1].percentage !== r.percentage) pos = n + 1;
        set(r, pos);
      });
    }
  };
  rank(
    (r) => r.section_id,
    (r, n) => (r.section_rank = n),
  );
  rank(
    (r) => r.class_id,
    (r, n) => (r.class_rank = n),
  );
  return out;
}

/** Stats over a list of results (pass rate excludes withheld; averages over ranked results). */
export function resultStats(rs: StudentResult[]): { stats: ResultStats; subjects: SubjectStat[] } {
  const stats: ResultStats = {
    students: rs.length,
    passed: 0,
    failed: 0,
    compartment: 0,
    withheld: 0,
    pass_rate: 0,
    average: 0,
    highest: 0,
    acknowledged: 0,
  };
  let sum = 0;
  let ranked = 0;
  const subs = new Map<string, SubjectStat & { sum: number; passed: number }>();
  for (const r of rs) {
    if (r.acknowledged_at) stats.acknowledged!++;
    if (r.result === 'pass') stats.passed++;
    else if (r.result === 'fail') stats.failed++;
    else if (r.result === 'compartment') stats.compartment++;
    else stats.withheld++;
    if (r.result !== 'withheld' && r.total_max > 0) {
      sum += r.percentage;
      ranked++;
      stats.highest = Math.max(stats.highest, r.percentage);
    }
    for (const sj of r.subjects) {
      if (sj.mode !== 'marks' || sj.percentage == null) continue;
      const a = subs.get(sj.subject_id) ?? {
        subject_id: sj.subject_id,
        name: sj.subject_name,
        students: 0,
        average: 0,
        highest: 0,
        pass_rate: 0,
        sum: 0,
        passed: 0,
      };
      a.students++;
      a.sum += sj.percentage;
      a.highest = Math.max(a.highest, sj.percentage);
      if (sj.is_pass) a.passed++;
      subs.set(sj.subject_id, a);
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (ranked) stats.average = r2(sum / ranked);
  const decided = stats.students - stats.withheld;
  if (decided) stats.pass_rate = r2((stats.passed / decided) * 100);
  const subjects = [...subs.values()]
    .map(({ sum: s, passed, ...st }) => ({
      ...st,
      average: r2(s / st.students),
      pass_rate: r2((passed / st.students) * 100),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { stats, subjects };
}
