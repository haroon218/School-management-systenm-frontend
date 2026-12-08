import type { ExamStatus, ExamSummary } from './exams.models';

/** Regular exams stand alone; supplementary and improvement exams re-run an earlier one (E5, D098). */
export type ExamKind = 'regular' | 'supplementary' | 'improvement';

export const KIND_LABEL: Record<ExamKind, string> = {
  regular: 'Regular',
  supplementary: 'Supplementary',
  improvement: 'Improvement',
};

export const KIND_HINT: Record<ExamKind, string> = {
  regular: 'A normal exam for whole classes.',
  supplementary:
    'For students with a compartment result. They re-sit the subjects they failed; the new mark replaces the old one.',
  improvement: 'Students opt in to re-sit chosen subjects; the better of the two marks counts.',
};

export interface CandidateSubject {
  id: string;
  name: string;
}

export interface PoolStudent {
  enrollment_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_id: string;
  class_name: string;
  section_name: string;
  result: 'pass' | 'fail' | 'compartment' | 'withheld';
  percentage: number;
  failed_subjects: CandidateSubject[];
  /** The parent exam's subjects for the student's class. */
  subjects: CandidateSubject[];
  /** Subjects the student is entered for; empty = not a candidate. */
  chosen: string[];
  source?: 'compartment' | 'manual' | '';
}

export interface CandidateList {
  kind: ExamKind;
  parent_exam_id: string;
  parent_name: string;
  editable: boolean;
  candidates: number;
  compartment: number;
  students: PoolStudent[];
}

export interface CandidateInput {
  enrollment_id: string;
  subject_ids: string[];
}

export interface ReexamLink {
  id: string;
  name: string;
  kind: ExamKind;
  status: ExamStatus;
}

export const REEXAM_ERRORS: Record<string, string> = {
  parent_not_found: 'Pick an exam from this branch and year.',
  parent_not_regular: 'Only a regular exam can be re-taken.',
  parent_not_computed: 'Compute the earlier exam’s results first.',
  not_reexam: 'This exam isn’t a re-exam.',
  candidates_closed: 'Candidates can only change while the exam is a draft or scheduled.',
  not_supplementary: 'Only a supplementary exam takes the compartment students.',
  no_candidates: 'Enter at least one candidate first.',
};

/** Exams a re-exam may follow: regular ones with results. */
export function parentChoices(exams: ExamSummary[]): ExamSummary[] {
  return exams.filter(
    (e) =>
      (e.kind ?? 'regular') === 'regular' &&
      (e.status === 'computed' || e.status === 'published' || e.status === 'locked'),
  );
}

/** Subjects a student may pick: failed ones for a supplementary, any for an improvement. */
export function pickable(kind: ExamKind, s: PoolStudent): CandidateSubject[] {
  return kind === 'supplementary' ? s.failed_subjects : s.subjects;
}

/** Toggles one subject for a student; returns a new list. */
export function toggleSubject(
  students: PoolStudent[],
  enrollmentId: string,
  subjectId: string,
): PoolStudent[] {
  return students.map((s) =>
    s.enrollment_id !== enrollmentId
      ? s
      : {
          ...s,
          chosen: s.chosen.includes(subjectId)
            ? s.chosen.filter((x) => x !== subjectId)
            : [...s.chosen, subjectId],
        },
  );
}

/** Enters (all pickable subjects) or removes a student. */
export function toggleStudent(
  kind: ExamKind,
  students: PoolStudent[],
  enrollmentId: string,
): PoolStudent[] {
  return students.map((s) =>
    s.enrollment_id !== enrollmentId
      ? s
      : { ...s, chosen: s.chosen.length ? [] : pickable(kind, s).map((x) => x.id) },
  );
}

/** The request body: students with at least one subject, in list order. */
export function candidatePayload(students: PoolStudent[]): CandidateInput[] {
  return students
    .filter((s) => s.chosen.length)
    .map((s) => ({ enrollment_id: s.enrollment_id, subject_ids: [...s.chosen] }));
}

export interface PoolFilter {
  q?: string;
  classId?: string;
  only?: 'all' | 'entered' | 'not_entered';
}

export function filterPool(students: PoolStudent[], f: PoolFilter): PoolStudent[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return students.filter(
    (s) =>
      (!f.classId || s.class_id === f.classId) &&
      (f.only !== 'entered' || s.chosen.length > 0) &&
      (f.only !== 'not_entered' || s.chosen.length === 0) &&
      (!q ||
        s.full_name.toLowerCase().includes(q) ||
        s.admission_no.toLowerCase().includes(q) ||
        s.roll_no.toLowerCase() === q),
  );
}

/** Counts for the summary line: entered students and papers to sit. */
export function candidateCounts(students: PoolStudent[]): { students: number; papers: number } {
  const entered = students.filter((s) => s.chosen.length);
  return { students: entered.length, papers: entered.reduce((n, s) => n + s.chosen.length, 0) };
}

/** True when the edited list differs from what was loaded. */
export function candidatesDirty(before: PoolStudent[], after: PoolStudent[]): boolean {
  const key = (l: PoolStudent[]) =>
    JSON.stringify(candidatePayload(l).map((c) => [c.enrollment_id, [...c.subject_ids].sort()]));
  return key(before) !== key(after);
}
