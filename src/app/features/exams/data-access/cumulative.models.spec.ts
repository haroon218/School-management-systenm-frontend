import { describe, expect, it } from 'vitest';
import {
  type CumulativeRow,
  gpaText,
  mean,
  pct,
  rankRows,
  runningCumulative,
  yearFigure,
} from './cumulative.models';
import { ExamsDemoBackend } from './exams.demo';

const r = (
  kind: 'exam' | 'term' | 'year' | 'other',
  percentage: number,
  gpa: number | null = null,
) => ({ kind, percentage, gpa, result: 'pass' as const });

describe('cumulative figures (E10, same rules as the backend)', () => {
  it('rounds the mean half up to 2 decimals', () => {
    expect(mean([60, 70.01])).toBe(65.01); // 6500.5 → 6501
    expect(mean([3.5, 3.25, 3])).toBe(3.25);
    expect(mean([])).toBeNull();
  });

  it('takes the year from the latest year result, then terms, then other, then exams', () => {
    const y = yearFigure([
      r('term', 70, 3),
      r('year', 80, 3.4),
      r('term', 90, 4),
      r('year', 82, 3.5),
    ]);
    expect(y).toMatchObject({
      basis: 'year',
      percentage: 82,
      gpa: 3.5,
      outcome: 'pass',
      used: [3],
    });
    expect(yearFigure([r('exam', 50), r('term', 60, 2.5), r('term', 70.01, 3)])).toMatchObject({
      basis: 'term',
      percentage: 65.01,
      gpa: 2.75,
      outcome: '',
    });
    expect(yearFigure([r('exam', 10), r('other', 90, 4)]).basis).toBe('other');
    expect(yearFigure([r('exam', 60), r('exam', 65)])).toMatchObject({
      basis: 'exam',
      percentage: 62.5,
    });
  });

  it('has a GPA only when every deciding result has one', () => {
    expect(yearFigure([r('term', 70, 3), r('term', 80)]).gpa).toBeNull();
  });

  it('weighs years equally and stops the CGPA once a year has no GPA', () => {
    const c = runningCumulative([
      { percentage: 82, gpa: 3.5 },
      { percentage: 65.01, gpa: 2.75 },
      { percentage: 62.5, gpa: null },
      { percentage: 90, gpa: 4 },
    ]);
    expect(c.map((x) => x.cumulative_percentage)).toEqual([82, 73.51, 69.84, 74.88]);
    expect(c.map((x) => x.cgpa)).toEqual([3.5, 3.13, null, null]);
  });

  it('ranks by CGPA then cumulative %, ties share a rank, no figures go last unranked', () => {
    const row = (full_name: string, cgpa: number | null, cum: number | null): CumulativeRow => ({
      student_id: full_name,
      full_name,
      admission_no: '',
      roll_no: '',
      years: [],
      cumulative_percentage: cum,
      cgpa,
      rank: null,
    });
    const out = rankRows([
      row('A', 3, 70),
      row('B', 3.5, 80),
      row('C', null, null),
      row('D', 3, 70),
      row('E', 3, 75),
    ]);
    expect(out.map((x) => x.full_name + (x.rank ?? '-')).join(' ')).toBe('B1 E2 A3 D3 C-');
    const byPct = rankRows([row('X', null, 60), row('Y', null, 72), row('Z', null, 60)]);
    expect(byPct.map((x) => x.full_name + x.rank).join(' ')).toBe('Y1 X2 Z2');
  });

  it('formats figures', () => {
    expect(pct(86.5)).toBe('86.5%');
    expect(pct(null)).toBe('—');
    expect(gpaText(3.4)).toBe('3.40');
    expect(gpaText(undefined)).toBe('—');
  });
});

describe('ExamsDemoBackend transcripts (E10)', () => {
  it('builds a two-year transcript and ranked section standings', () => {
    const d = new ExamsDemoBackend();
    const sheet = d.aggregations('b-main', 'y-2627');
    const someone = d.cumulative(firstSection(d));
    expect(someone.year_names).toEqual(['2025–26', '2026–27']);
    expect(someone.rows.length).toBeGreaterThan(0);
    expect(someone.rows[0]!.rank).toBe(1);
    const t = d.transcript(someone.rows[0]!.student_id);
    expect(t.years.map((y) => y.basis)).toEqual(['year', 'exam']);
    expect(t.years[1]!.results.every((x) => x.kind === 'exam')).toBe(true);
    expect(t.cumulative_percentage).toBe(mean(t.years.map((y) => y.percentage!)));
    expect(sheet.items.find((a) => a.id === 'agg-2')!.kind).toBe('term');
  });

  it('changes what a combined result counts as, in any status', () => {
    const d = new ExamsDemoBackend();
    expect(d.setAggregationKind('agg-1', 'year').kind).toBe('year');
    expect(() => d.setAggregationKind('agg-1', 'final' as never)).toThrow();
  });

  it('refuses an unknown student', () => {
    expect(() => new ExamsDemoBackend().transcript('nobody')).toThrow();
  });
});

function firstSection(d: ExamsDemoBackend): string {
  return d.lookups('b-main', 'y-2627').classes[0]!.sections[0]!.id;
}
