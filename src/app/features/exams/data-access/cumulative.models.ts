import type { BadgeTone } from '../../../shared/ui';
import type { ResultOutcome, ResultSubject } from './results.models';

/** What a combined result stands for (E10, D103). Year results decide transcripts. */
export type AggKind = 'term' | 'year' | 'other';
/** Which results make a year's figure on a transcript. */
export type TranscriptBasis = AggKind | 'exam';

export const AGG_KIND: Record<AggKind, { label: string; hint: string }> = {
  term: { label: 'Term result', hint: 'Averaged with the other term results of the year.' },
  year: { label: 'Year result', hint: 'Decides the year on transcripts and in CGPA.' },
  other: { label: 'Other', hint: 'Counts only when the year has no term or year result.' },
};
export const AGG_KINDS = Object.keys(AGG_KIND) as AggKind[];

export const BASIS: Record<TranscriptBasis, string> = {
  year: 'Year result',
  term: 'Average of term results',
  other: 'Average of combined results',
  exam: 'Average of exams',
};

export interface TranscriptResult {
  id: string;
  title: string;
  kind: TranscriptBasis;
  percentage: number;
  gpa: number | null;
  grade: string;
  result: ResultOutcome;
  section_rank: number | null;
  total_obtained: number;
  total_max: number;
  published_at: string | null;
}

export interface TranscriptYear {
  year_id: string;
  year_name: string;
  class_name: string;
  section_name: string;
  results: TranscriptResult[];
  basis: TranscriptBasis;
  percentage: number | null;
  gpa: number | null;
  /** The year result's outcome when a year result decides the year; '' otherwise. */
  outcome: ResultOutcome | '';
  cumulative_percentage: number | null;
  cgpa: number | null;
  subjects_from: string;
  subjects: ResultSubject[];
}

export interface TranscriptStudent {
  id: string;
  full_name: string;
  admission_no: string;
  dob: string;
  gender: string;
  admission_date: string;
  status: string;
  branch_name: string;
  class_name: string;
  section_name: string;
  roll_no: string;
}

export interface Transcript {
  school: string;
  student: TranscriptStudent;
  years: TranscriptYear[];
  cumulative_percentage: number | null;
  cgpa: number | null;
  issued_on: string;
}

export interface CumulativeYear {
  year_name: string;
  basis: TranscriptBasis;
  percentage: number | null;
  gpa: number | null;
}

export interface CumulativeRow {
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  years: CumulativeYear[];
  cumulative_percentage: number | null;
  cgpa: number | null;
  rank: number | null;
}

export interface CumulativeList {
  section_id: string;
  section_name: string;
  class_name: string;
  year_name: string;
  /** Column order, oldest first. */
  year_names: string[];
  has_gpa: boolean;
  rows: CumulativeRow[];
}

export const KIND_TONE: Record<TranscriptBasis, BadgeTone> = {
  year: 'success',
  term: 'info',
  other: 'neutral',
  exam: 'neutral',
};

/** Mean of numbers to 2 decimals, half up (the backend works in hundredths the same way); null when empty. */
export function mean(vs: number[]): number | null {
  if (!vs.length) return null;
  const sum = vs.reduce((s, v) => s + Math.round(v * 100), 0);
  return Math.floor((sum * 2 + vs.length) / (2 * vs.length)) / 100;
}

interface CumInput {
  kind: TranscriptBasis;
  percentage: number;
  gpa: number | null;
  result: ResultOutcome;
}

/**
 * A year's figure from its published results (oldest first), as the backend works it out:
 * the latest year result, else the mean of term results, else other combined results, else exams.
 */
export function yearFigure(rs: CumInput[]): {
  basis: TranscriptBasis;
  percentage: number | null;
  gpa: number | null;
  outcome: ResultOutcome | '';
  used: number[];
} {
  for (const basis of ['year', 'term', 'other', 'exam'] as const) {
    let idx = rs.map((r, i) => (r.kind === basis ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    if (basis === 'year') idx = [idx[idx.length - 1]!];
    const used = idx.map((i) => rs[i]!);
    const gpas = used.map((r) => r.gpa).filter((g): g is number => g != null);
    return {
      basis,
      percentage: mean(used.map((r) => r.percentage)),
      gpa: gpas.length === used.length ? mean(gpas) : null,
      outcome: basis === 'year' ? used[0]!.result : '',
      used: idx,
    };
  }
  return { basis: 'exam', percentage: null, gpa: null, outcome: '', used: [] };
}

/** Running cumulative % and CGPA over year figures, each year weighted equally. */
export function runningCumulative(
  years: { percentage: number | null; gpa: number | null }[],
): { cumulative_percentage: number | null; cgpa: number | null }[] {
  const ps: number[] = [];
  const gs: number[] = [];
  let allGpa = true;
  return years.map((y) => {
    if (y.percentage != null) ps.push(y.percentage);
    if (y.percentage != null) {
      if (y.gpa == null) allGpa = false;
      else gs.push(y.gpa);
    }
    return { cumulative_percentage: mean(ps), cgpa: allGpa ? mean(gs) : null };
  });
}

/**
 * Ranks by CGPA (then cumulative %) when any row has one, else cumulative %; ties share a rank and keep
 * their order; rows without figures get no rank and go last.
 */
export function rankRows(rows: CumulativeRow[]): CumulativeRow[] {
  const byGpa = rows.some((r) => r.cgpa != null);
  const key = (r: CumulativeRow) => (byGpa ? r.cgpa : r.cumulative_percentage);
  const sorted = [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka == null || kb == null) return (ka == null ? 1 : 0) - (kb == null ? 1 : 0);
    if (kb !== ka) return kb - ka;
    return byGpa ? (b.cumulative_percentage ?? -1) - (a.cumulative_percentage ?? -1) : 0;
  });
  let prev: string | null = null;
  let rank = 0;
  sorted.forEach((r, i) => {
    const k = key(r);
    if (k == null) {
      r.rank = null;
      return;
    }
    const sig = byGpa ? `${k}|${r.cumulative_percentage}` : `${k}`;
    if (sig !== prev) rank = i + 1;
    prev = sig;
    r.rank = rank;
  });
  return sorted;
}

/** "86.5%" or "—". */
export function pct(v: number | null | undefined): string {
  return v == null ? '—' : `${v}%`;
}

/** "3.42" or "—". */
export function gpaText(v: number | null | undefined): string {
  return v == null ? '—' : v.toFixed(2);
}

export const CUMULATIVE_ERRORS: Record<string, string> = {
  year_closed: 'This academic year is closed, so its results can’t change.',
  not_found: 'Not found — it may have been removed.',
};
