import {
  type CumulativeList,
  type CumulativeRow,
  rankRows,
  runningCumulative,
  type Transcript,
  type TranscriptBasis,
  type TranscriptResult,
  type TranscriptYear,
  yearFigure,
} from './cumulative.models';
import type { ResultSubject, StudentResult } from './results.models';

/** A published exam or combined result in the demo, with its results. */
export interface DemoSource {
  id: string;
  title: string;
  kind: TranscriptBasis;
  /** Exam start date or publish date — orders results within the year. */
  sort: string;
  results: StudentResult[];
}

export interface DemoPupil {
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_name: string;
  section_name: string;
}

const PREV_YEAR = { id: 'y-2526', name: '2025–26' };
const GRADES: [number, string][] = [
  [90, 'A+'],
  [80, 'A'],
  [70, 'B'],
  [60, 'C'],
  [50, 'D'],
  [40, 'E'],
  [0, 'F'],
];
const gradeOf = (p: number) => GRADES.find(([min]) => p >= min)![1];

/** A small, stable number from an id, so the demo's earlier year looks the same on every load. */
function seed(id: string): number {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 10_007;
  return h;
}

function lowerClass(name: string): string {
  const m = /(\d+)$/.exec(name);
  return m ? name.replace(/\d+$/, String(Math.max(1, +m[1]! - 1))) : name;
}

/** The demo's 2025–26 year result for a pupil: one published year result with a few subjects. */
function earlierYear(p: DemoPupil, like: ResultSubject[]): TranscriptYear {
  const pct = 55 + (seed(p.student_id) % 40) + (seed(p.full_name) % 100) / 100;
  const percentage = Math.round(pct * 100) / 100;
  const subjects = like.slice(0, 5).map((s, i) => {
    const sp = Math.min(98, Math.max(35, Math.round(percentage + ((i * 7) % 13) - 6)));
    return {
      ...s,
      status: 'sat' as const,
      mode: 'marks' as const,
      obtained: sp,
      max: 100,
      percentage: sp,
      grade: gradeOf(sp),
      grade_point: null,
      is_pass: sp >= 40,
      grace: 0,
    };
  });
  const result: TranscriptResult = {
    id: `tr-prev-${p.student_id}`,
    title: 'Annual result',
    kind: 'year',
    percentage,
    gpa: null,
    grade: gradeOf(percentage),
    result: 'pass',
    section_rank: (seed(p.student_id) % 12) + 1,
    total_obtained: subjects.reduce((s, x) => s + x.obtained, 0),
    total_max: subjects.length * 100,
    published_at: '2026-03-28T09:00:00Z',
  };
  return {
    year_id: PREV_YEAR.id,
    year_name: PREV_YEAR.name,
    class_name: lowerClass(p.class_name),
    section_name: p.section_name,
    results: [result],
    basis: 'year',
    percentage,
    gpa: null,
    outcome: 'pass',
    cumulative_percentage: null,
    cgpa: null,
    subjects_from: result.title,
    subjects,
  };
}

/** A pupil's transcript from the demo's published results (this year) plus a stable earlier year. */
export function demoTranscript(
  school: string,
  pupil: DemoPupil,
  year: { id: string; name: string },
  sources: DemoSource[],
  today: string,
): Transcript {
  const mine = [...sources]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map((s) => ({ s, r: s.results.find((r) => r.student_id === pupil.student_id) }))
    .filter((x): x is { s: DemoSource; r: StudentResult } => !!x.r?.published_at);
  const like = mine.at(-1)?.r.subjects ?? [];
  const years: TranscriptYear[] = [earlierYear(pupil, like)];
  if (mine.length) {
    const results: TranscriptResult[] = mine.map(({ s, r }) => ({
      id: r.id,
      title: s.title,
      kind: s.kind,
      percentage: r.percentage,
      gpa: r.gpa,
      grade: r.grade,
      result: r.result,
      section_rank: r.section_rank,
      total_obtained: r.total_obtained,
      total_max: r.total_max,
      published_at: r.published_at,
    }));
    const f = yearFigure(results);
    const head = mine[f.used.at(-1)!]!;
    years.push({
      year_id: year.id,
      year_name: year.name,
      class_name: head.r.class_name,
      section_name: head.r.section_name,
      results,
      basis: f.basis,
      percentage: f.percentage,
      gpa: f.gpa,
      outcome: f.outcome,
      cumulative_percentage: null,
      cgpa: null,
      subjects_from: head.s.title,
      subjects: head.r.subjects,
    });
  }
  runningCumulative(years).forEach((c, i) => Object.assign(years[i]!, c));
  const last = years.at(-1)!;
  return {
    school,
    student: {
      id: pupil.student_id,
      full_name: pupil.full_name,
      admission_no: pupil.admission_no,
      dob: '',
      gender: '',
      admission_date: '2024-04-01',
      status: 'active',
      branch_name: 'Main Campus',
      class_name: pupil.class_name,
      section_name: pupil.section_name,
      roll_no: pupil.roll_no,
    },
    years,
    cumulative_percentage: last.cumulative_percentage,
    cgpa: last.cgpa,
    issued_on: today,
  };
}

/** A section's cumulative standings built from each pupil's demo transcript. */
export function demoCumulative(
  section: { id: string; name: string; class_name: string; year_name: string },
  transcripts: Transcript[],
): CumulativeList {
  const rows: CumulativeRow[] = transcripts.map((t) => ({
    student_id: t.student.id,
    full_name: t.student.full_name,
    admission_no: t.student.admission_no,
    roll_no: t.student.roll_no,
    years: t.years.map((y) => ({
      year_name: y.year_name,
      basis: y.basis,
      percentage: y.percentage,
      gpa: y.gpa,
    })),
    cumulative_percentage: t.cumulative_percentage,
    cgpa: t.cgpa,
    rank: null,
  }));
  const names = [...new Set(transcripts.flatMap((t) => t.years.map((y) => y.year_name)))];
  return {
    section_id: section.id,
    section_name: section.name,
    class_name: section.class_name,
    year_name: section.year_name,
    year_names: names.sort(),
    has_gpa: rows.some((r) => r.cgpa != null),
    rows: rankRows(rows),
  };
}
