import type { EChartsCoreOption } from 'echarts/core';
import type { IdName } from './exams.models';
import type { ResultStats } from './results.models';

/** Result analysis of one exam (E6, API D099). Percentages are numbers with two decimals. */

export interface GradeCount {
  grade: string;
  students: number;
  fail: boolean;
}

export interface Bucket {
  from: number;
  to: number;
  students: number;
}

export interface AnalysisOverview extends ResultStats {
  lowest: number;
  median: number;
}

export interface SectionStat {
  class_id: string;
  class_name: string;
  section_id: string | null;
  section_name: string;
  students: number;
  passed: number;
  pass_rate: number;
  average: number;
  highest: number;
  lowest: number;
}

export interface Topper {
  rank: number;
  enrollment_id: string;
  student_id: string;
  full_name: string;
  class_name: string;
  section_name: string;
  percentage: number;
  grade: string;
  result_id?: string;
}

export interface SubjectAnalysis {
  subject_id: string;
  name: string;
  students: number;
  absent: number;
  passed: number;
  pass_rate: number;
  average: number;
  highest: number;
  lowest: number;
  grades: GradeCount[];
  toppers: Topper[];
}

export interface TeacherLine {
  class_name: string;
  section_name: string;
  subject_name: string;
  students: number;
  pass_rate: number;
  average: number;
}

export interface TeacherStat {
  employee_id: string | null;
  name: string;
  students: number;
  pass_rate: number;
  average: number;
  lines: TeacherLine[];
}

export interface WeakStudent {
  result_id: string;
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_name: string;
  section_name: string;
  percentage: number;
  result: 'pass' | 'fail' | 'compartment' | 'withheld';
  failed_subjects: string[];
  attendance_percent: number | null;
}

export interface SubjectDelta {
  subject_id: string;
  name: string;
  average: number | null;
  prev_average: number | null;
  pass_rate: number | null;
  prev_pass_rate: number | null;
}

export interface Mover {
  student_id: string;
  full_name: string;
  class_name: string;
  section_name: string;
  percentage: number;
  prev_percentage: number;
  change: number;
}

export interface Comparison {
  exam_id: string;
  name: string;
  year_name: string;
  current: ResultStats;
  previous: ResultStats;
  subjects: SubjectDelta[];
  matched: number;
  improved: number;
  declined: number;
  risers: Mover[];
  fallers: Mover[];
}

export interface CompareOption {
  id: string;
  name: string;
  year_name: string;
}

export interface Analysis {
  exam_id: string;
  name: string;
  status: string;
  classes: IdName[];
  section_list: { id: string; name: string; class_id: string }[];
  overview: AnalysisOverview;
  grades: GradeCount[];
  buckets: Bucket[];
  sections: SectionStat[];
  subjects: SubjectAnalysis[];
  teachers: TeacherStat[];
  toppers: Topper[];
  weak_below: number;
  weak_total: number;
  weak: WeakStudent[];
  compare: Comparison | null;
  compare_options: CompareOption[];
}

export interface AnalysisFilter {
  class_id?: string;
  section_id?: string;
  compare_exam_id?: string;
  /** Whole percentage, 1–100. */
  weak_below?: number;
}

/** Change between two figures, rounded to one decimal; null when either is missing. */
export function change(now: number | null, before: number | null): number | null {
  if (now == null || before == null) return null;
  return Math.round((now - before) * 10) / 10;
}

/** "+4.2", "−1.5" or "0" for a change in percentage points. */
export function signed(n: number | null): string {
  if (n == null) return '—';
  if (n === 0) return '0';
  return (n > 0 ? '+' : '−') + Math.abs(n).toFixed(1).replace(/\.0$/, '');
}

export function changeTone(n: number | null): 'success' | 'danger' | 'neutral' {
  return n == null || n === 0 ? 'neutral' : n > 0 ? 'success' : 'danger';
}

/** Sections of the picked class (or all). */
export function sectionsFor(a: Analysis | null, classId: string): { id: string; name: string }[] {
  return (a?.section_list ?? []).filter((s) => !classId || s.class_id === classId);
}

/** Query params that open a catalog report with this exam (and class) picked. */
export function reportParams(
  examId: string,
  f: AnalysisFilter,
  extra: Record<string, string | number> = {},
) {
  return { exam_id: examId, ...(f.class_id ? { class_id: f.class_id } : {}), ...extra };
}

const tooltipAxis = { trigger: 'axis', axisPointer: { type: 'shadow' } };

/** Students per grade, best first; failing grades in the danger colour. */
export function gradeChart(grades: GradeCount[], danger: string): EChartsCoreOption {
  return {
    tooltip: { ...tooltipAxis, valueFormatter: (v: number) => `${v} students` },
    xAxis: { type: 'category', data: grades.map((g) => g.grade) },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        type: 'bar',
        name: 'Students',
        barMaxWidth: 28,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        data: grades.map((g) =>
          g.fail ? { value: g.students, itemStyle: { color: danger } } : g.students,
        ),
      },
    ],
  };
}

/** Students per 10-point percentage band. */
export function bucketChart(buckets: Bucket[]): EChartsCoreOption {
  return {
    tooltip: { ...tooltipAxis, valueFormatter: (v: number) => `${v} students` },
    xAxis: {
      type: 'category',
      data: buckets.map((b) => (b.to >= 100 ? `${b.from}–100` : `${b.from}–${b.to}`)),
      axisLabel: { interval: 0, fontSize: 10 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        type: 'bar',
        name: 'Students',
        barMaxWidth: 28,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        data: buckets.map((b) => b.students),
      },
    ],
  };
}

/** Subject averages; with a comparison the earlier exam is a second, muted series. */
export function subjectChart(
  subjects: SubjectAnalysis[],
  cmp: Comparison | null,
): EChartsCoreOption {
  const names = subjects.map((s) => s.name);
  const series: object[] = [
    {
      type: 'bar',
      name: 'This exam',
      barMaxWidth: 22,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      data: subjects.map((s) => s.average),
    },
  ];
  if (cmp) {
    const prev = new Map(cmp.subjects.map((s) => [s.subject_id, s.prev_average]));
    series.push({
      type: 'bar',
      name: cmp.name,
      barMaxWidth: 22,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      data: subjects.map((s) => prev.get(s.subject_id) ?? null),
    });
  }
  return {
    tooltip: { ...tooltipAxis, valueFormatter: (v: number | null) => (v == null ? '—' : `${v}%`) },
    legend: cmp ? { top: 0, right: 0 } : undefined,
    xAxis: {
      type: 'category',
      data: names,
      axisLabel: { interval: 0, rotate: names.length > 6 ? 30 : 0 },
    },
    yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    series,
  };
}

/** The busiest grade (for a sentence under the chart). */
export function topGrade(grades: GradeCount[]): GradeCount | null {
  return grades.reduce<GradeCount | null>(
    (b, g) => (g.students > (b?.students ?? 0) ? g : b),
    null,
  );
}
