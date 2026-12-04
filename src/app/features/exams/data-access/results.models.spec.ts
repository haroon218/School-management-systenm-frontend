import { describe, expect, it } from 'vitest';
import type { Band } from './exams.models';
import {
  type AggExam,
  aggregationErrors,
  type CalcStudent,
  type CalcSubject,
  computeResults,
  ordinal,
  resultStats,
  type StudentResult,
  weighted,
} from './results.models';

const BANDS: Band[] = [
  { min_percent: 80, max_percent: 100, grade: 'A', grade_point: 4, remark: '', is_fail: false },
  { min_percent: 60, max_percent: 79.99, grade: 'B', grade_point: 3, remark: '', is_fail: false },
  { min_percent: 33, max_percent: 59.99, grade: 'C', grade_point: 2, remark: '', is_fail: false },
  { min_percent: 0, max_percent: 32.99, grade: 'F', grade_point: 0, remark: '', is_fail: true },
];

const sub = (id: string, obtained: number, x: Partial<CalcSubject> = {}): CalcSubject => ({
  subject_id: id,
  subject_name: id,
  mode: 'marks',
  status: 'sat',
  obtained,
  max: 100,
  pass: 33,
  grade: '',
  ...x,
});

const stu = (id: string, section: string, subjects: CalcSubject[]): CalcStudent => ({
  enrollment_id: id,
  class_id: 'c1',
  section_id: section,
  subjects,
});

describe('results maths', () => {
  it('formats ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 112].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '101st',
      '112th',
    ]);
    expect(ordinal(null)).toBe('—');
  });

  it('weights to two decimals, half up', () => {
    expect(weighted([80, 60], [25, 75])).toBe(65);
    expect(weighted([70.01, 70], [50, 50])).toBe(70.01); // 70.005 → 70.01
    expect(weighted([], [])).toBe(0);
  });

  it('totals, grades, outcomes and competition ranks', () => {
    const rs = computeResults(
      [
        stu('a', 's1', [sub('m', 90), sub('e', 70)]), // 80%
        stu('b', 's1', [sub('m', 80), sub('e', 80)]), // 80%
        stu('c', 's2', [sub('m', 20), sub('e', 50)]), // fail 1
        stu('d', 's2', [sub('m', 90), sub('e', 0, { status: 'missing' })]), // withheld
        stu('e', 's2', [sub('m', 60), sub('e', 0, { status: 'absent' })]), // absent → 0, fail
        stu('f', 's2', [
          sub('m', 70),
          sub('e', 0, { status: 'exempt' }),
          sub('art', 0, { mode: 'grade', grade: 'A' }),
        ]),
      ],
      BANDS,
      true,
      0,
    );
    const by = Object.fromEntries(rs.map((r) => [r.enrollment_id, r]));
    expect(by['a'].percentage).toBe(80);
    expect(by['a'].grade).toBe('A');
    expect(by['a'].gpa).toBe(3.5);
    expect([by['a'].class_rank, by['b'].class_rank]).toEqual([1, 1]);
    expect(by['f'].class_rank).toBe(3); // 70%
    expect(by['f'].total_max).toBe(100); // exempt subject drops out
    expect(by['f'].subjects[2].grade).toBe('A');
    expect(by['c'].result).toBe('fail');
    expect(by['e'].result).toBe('fail');
    expect(by['e'].subjects[1].obtained).toBe(0);
    expect(by['d'].result).toBe('withheld');
    expect(by['d'].class_rank).toBeNull();
    expect(by['f'].section_rank).toBe(1);
  });

  it('uses compartment when few subjects fail', () => {
    const [r] = computeResults([stu('a', 's', [sub('m', 20), sub('e', 70)])], BANDS, false, 1);
    expect(r.result).toBe('compartment');
    expect(r.gpa).toBeNull();
  });

  it('aggregates stats', () => {
    const rs = computeResults(
      [
        stu('a', 's', [sub('m', 90)]),
        stu('b', 's', [sub('m', 20)]),
        stu('c', 's', [sub('m', 0, { status: 'missing' })]),
      ],
      BANDS,
      false,
      0,
    ) as unknown as StudentResult[];
    const { stats, subjects } = resultStats(rs);
    expect(stats).toMatchObject({
      students: 3,
      passed: 1,
      failed: 1,
      withheld: 1,
      pass_rate: 50,
      average: 55,
      highest: 90,
    });
    expect(subjects[0]).toMatchObject({ students: 2, average: 55, pass_rate: 50 });
  });

  it('validates combined results', () => {
    const exams: AggExam[] = [
      { id: 'x1', name: 'Mid', status: 'computed', default_weight: 30, class_ids: ['c1', 'c2'] },
      { id: 'x2', name: 'Final', status: 'computed', default_weight: 70, class_ids: ['c1'] },
    ];
    const ok = {
      name: 'Annual',
      class_ids: ['c1', 'c2'],
      components: [
        { exam_id: 'x1', weight: 30 },
        { exam_id: 'x2', weight: 70 },
      ],
    };
    expect(aggregationErrors(ok, exams)).toEqual([]);
    expect(
      aggregationErrors({ ...ok, components: [{ exam_id: 'x2', weight: 100 }] }, exams),
    ).toEqual(['Every class must sit at least one of the exams.']);
    expect(
      aggregationErrors({ ...ok, name: ' ', components: [{ exam_id: 'x1', weight: 60 }] }, exams),
    ).toEqual(['Name the result.', 'Weights must add up to 100 (now 60).']);
  });
});
