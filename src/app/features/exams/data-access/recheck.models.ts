/** Mirrors the backend recheck requests API (E9, D102). */

import type { BadgeTone } from '../../../shared/ui';

export type RecheckStatus =
  'pending' | 'in_review' | 'changed' | 'unchanged' | 'rejected' | 'cancelled';
export type RecheckOutcome = 'changed' | 'unchanged' | 'rejected';
export type RecheckFilter = 'open' | 'closed' | '';

/** An exam's recheck window: the last day families can ask and the fee per paper. */
export interface RecheckWindow {
  until: string | null;
  fee_minor: number;
  open: boolean;
  /** Pending + in review (staff). */
  pending: number;
}

export interface Recheck {
  id: string;
  exam_id: string;
  exam_name: string;
  result_id: string;
  paper_id: string;
  subject_name: string;
  assessment_mode: 'marks' | 'grade';
  max_marks: number;
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_name: string;
  section_name: string;
  section_id: string;
  reason: string;
  status: RecheckStatus;
  marks_before: number | null;
  grade_before: string;
  marks_after: number | null;
  grade_after: string;
  outcome_note: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  fee_minor: number;
  invoice_no: string;
  requested_by_name: string;
  created_at: string;
  mine: boolean;
  can_decide: boolean;
}

export interface RecheckList {
  items: Recheck[];
  counts: Partial<Record<RecheckStatus, number>>;
}

export interface RecheckQuery {
  branch_id?: string;
  exam_id?: string;
  status?: RecheckFilter | RecheckStatus;
}

export interface RecheckResolveInput {
  outcome: RecheckOutcome;
  marks_obtained?: number | null;
  grade?: string;
  note: string;
}

export const RECHECK_STATUS: Record<RecheckStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  in_review: { label: 'In review', tone: 'info' },
  changed: { label: 'Marks changed', tone: 'success' },
  unchanged: { label: 'Unchanged', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const RECHECK_OUTCOMES: { value: RecheckOutcome; label: string; hint: string }[] = [
  { value: 'changed', label: 'Marks changed', hint: 'Enter the corrected mark.' },
  { value: 'unchanged', label: 'Unchanged', hint: 'The original mark stands.' },
  { value: 'rejected', label: 'Rejected', hint: 'Not rechecked; say why.' },
];

/** Error codes the recheck endpoints return, in plain words. */
export const RECHECK_ERRORS: Record<string, string> = {
  recheck_closed: 'Rechecks for this exam are closed.',
  recheck_decided: 'This recheck has already been decided.',
  recheck_not_published: 'Open rechecks once the results are computed or published.',
  results_locked: "These results are locked; marks can't change.",
  recheck_no_mark: 'The student has no mark on this paper any more.',
  recheck_started: "The school has started on this recheck, so it can't be cancelled.",
  not_your_section: 'Only the subject teacher or an approver can decide this recheck.',
  academic_year_closed: 'This academic year is closed.',
};

export function isLive(s: RecheckStatus): boolean {
  return s === 'pending' || s === 'in_review';
}

/** "48 / 100", "B", or "—" for one side of a recheck. */
export function markText(marks: number | null, grade: string, max: number): string {
  if (grade) return grade;
  if (marks === null) return '—';
  return `${marks} / ${max}`;
}

/** "48 → 53" (or grades) once decided as changed; the original mark otherwise. */
export function changeText(r: Recheck): string {
  const before = markText(r.marks_before, r.grade_before, r.max_marks);
  if (r.status !== 'changed') return before;
  return `${before} → ${markText(r.marks_after, r.grade_after, r.max_marks)}`;
}

/** The window as one line for staff ("Open until Dec 31, 2026, Rs 500 per paper"). */
export function windowLine(
  w: RecheckWindow | null | undefined,
  money: (m: number) => string,
  date: (d: string) => string = (d) => d,
): string {
  if (!w?.until) return 'Rechecks not offered';
  const fee = w.fee_minor > 0 ? `, ${money(w.fee_minor)} per paper` : ', free';
  return (w.open ? 'Open until ' : 'Closed — was open until ') + date(w.until) + fee;
}

/** Problems with a decision before it's sent (field → message). */
export function resolveErrors(
  input: RecheckResolveInput,
  r: Pick<Recheck, 'assessment_mode' | 'max_marks' | 'marks_before' | 'grade_before'>,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (input.note.length > 500) out['note'] = 'Keep the note under 500 characters.';
  if (input.outcome === 'rejected' && !input.note.trim())
    out['note'] = 'Say why the recheck is rejected.';
  if (input.outcome !== 'changed') return out;
  if (r.assessment_mode === 'grade') {
    const g = (input.grade ?? '').trim();
    if (!g) out['mark'] = 'Enter the new grade.';
    else if (g === r.grade_before) out['mark'] = 'Same as before; choose "Unchanged" instead.';
    return out;
  }
  const m = input.marks_obtained;
  if (m === null || m === undefined || Number.isNaN(m)) out['mark'] = 'Enter the new mark.';
  else if (m < 0 || m > r.max_marks) out['mark'] = `Marks run from 0 to ${r.max_marks}.`;
  else if (Math.abs(m * 100 - Math.round(m * 100)) > 1e-6)
    out['mark'] = 'Use at most two decimals.';
  else if (m === r.marks_before) out['mark'] = 'Same as before; choose "Unchanged" instead.';
  return out;
}

/** The request body for a decision: marks only for "changed". */
export function resolveBody(
  input: RecheckResolveInput,
  mode: 'marks' | 'grade',
): RecheckResolveInput {
  const body: RecheckResolveInput = { outcome: input.outcome, note: input.note.trim() };
  if (input.outcome === 'changed') {
    if (mode === 'grade') body.grade = (input.grade ?? '').trim();
    else body.marks_obtained = input.marks_obtained ?? null;
  }
  return body;
}
