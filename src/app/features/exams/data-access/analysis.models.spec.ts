import { describe, expect, it } from 'vitest';
import { analyzeDemo, compareDemo, gradeOrder } from './analysis.demo';
import {
  bucketChart,
  change,
  changeTone,
  gradeChart,
  reportParams,
  signed,
  subjectChart,
  topGrade,
} from './analysis.models';
import { ExamsDemoBackend } from './exams.demo';
import type { StudentResult } from './results.models';

const sub = (id: string, pct: number, pass: boolean, status: 'sat' | 'absent' = 'sat') => ({
  subject_id: id,
  subject_name: id === 'm' ? 'Maths' : 'English',
  subject_code: id,
  mode: 'marks' as const,
  status,
  obtained: pct,
  max: 100,
  pass_marks: 33,
  percentage: pct,
  grade: pass ? 'A' : 'F',
  grade_point: null,
  is_pass: pass,
});

const res = (
  name: string,
  pct: number,
  result: StudentResult['result'],
  subjects: ReturnType<typeof sub>[],
  student = name,
): StudentResult =>
  ({
    id: `r-${name}`,
    enrollment_id: `e-${name}`,
    student_id: student,
    full_name: name,
    admission_no: `A-${name}`,
    roll_no: '1',
    class_id: 'c1',
    class_name: 'Class 1',
    section_id: 's1',
    section_name: 'A',
    total_obtained: pct,
    total_max: 100,
    percentage: pct,
    grade: pct >= 50 ? 'A' : 'F',
    result,
    attendance_percent: null,
    subjects,
  }) as unknown as StudentResult;

describe('analysis helpers', () => {
  it('formats changes', () => {
    expect(change(62.34, 60)).toBe(2.3);
    expect(change(null, 3)).toBeNull();
    expect(signed(2.3)).toBe('+2.3');
    expect(signed(-1)).toBe('−1');
    expect(signed(0)).toBe('0');
    expect(signed(null)).toBe('—');
    expect(changeTone(-0.5)).toBe('danger');
    expect(changeTone(0)).toBe('neutral');
  });

  it('builds report links and charts', () => {
    expect(reportParams('x', { class_id: 'c', section_id: 's' }, { top: 3 })).toEqual({
      exam_id: 'x',
      class_id: 'c',
      top: 3,
    });
    const g = gradeChart(
      [
        { grade: 'A', students: 3, fail: false },
        { grade: 'F', students: 1, fail: true },
      ],
      'red',
    ) as { series: { data: unknown[] }[] };
    expect(g.series[0].data).toEqual([3, { value: 1, itemStyle: { color: 'red' } }]);
    const b = bucketChart([{ from: 90, to: 100, students: 2 }]) as { xAxis: { data: string[] } };
    expect(b.xAxis.data).toEqual(['90–100']);
    expect(topGrade([{ grade: 'B', students: 4, fail: false }])?.grade).toBe('B');
  });

  it('adds the earlier exam as a second series', () => {
    const s = subjectChart(
      [
        {
          subject_id: 'm',
          name: 'Maths',
          students: 1,
          absent: 0,
          passed: 1,
          pass_rate: 100,
          average: 70,
          highest: 70,
          lowest: 70,
          grades: [],
          toppers: [],
        },
      ],
      {
        exam_id: 'p',
        name: 'Unit test',
        year_name: '',
        current: {} as never,
        previous: {} as never,
        subjects: [
          {
            subject_id: 'm',
            name: 'Maths',
            average: 70,
            prev_average: 60,
            pass_rate: 100,
            prev_pass_rate: 90,
          },
        ],
        matched: 0,
        improved: 0,
        declined: 0,
        risers: [],
        fallers: [],
      },
    ) as { series: { name: string; data: unknown[] }[] };
    expect(s.series.map((x) => x.name)).toEqual(['This exam', 'Unit test']);
    expect(s.series[1].data).toEqual([60]);
  });
});

describe('analyzeDemo', () => {
  const rs = [
    res('Ali', 90, 'pass', [sub('m', 95, true), sub('e', 85, true)]),
    res('Bina', 90, 'pass', [sub('m', 80, true), sub('e', 100, true)]),
    res('Cyrus', 45, 'pass', [sub('m', 40, true), sub('e', 50, true)]),
    res('Dua', 20, 'fail', [sub('m', 0, false, 'absent'), sub('e', 40, false)]),
  ];
  const order = gradeOrder([
    {
      min_percent: 50,
      max_percent: 100,
      grade: 'A',
      grade_point: null,
      remark: '',
      is_fail: false,
    },
    {
      min_percent: 0,
      max_percent: 49.99,
      grade: 'F',
      grade_point: null,
      remark: '',
      is_fail: true,
    },
  ]);

  it('matches the API rules', () => {
    const a = analyzeDemo(rs, order, (_s, subj) => (subj === 'm' ? 'Mr Khan' : ''), 50);
    expect(a.overview.median).toBe(67.5);
    expect(a.overview.lowest).toBe(20);
    expect(a.grades).toEqual([
      { grade: 'A', students: 2, fail: false },
      { grade: 'F', students: 2, fail: true },
    ]);
    expect(a.buckets[9].students).toBe(2);
    expect(a.toppers.map((t) => t.rank)).toEqual([1, 1, 3, 4]);
    const maths = a.subjects.find((s) => s.name === 'Maths')!;
    expect(maths.absent).toBe(1);
    expect(maths.students).toBe(4);
    expect(a.teachers.map((t) => t.name)).toEqual(['Mr Khan', 'No teacher assigned']);
    expect(a.teachers[0].pass_rate).toBe(75);
    expect(a.weak.map((w) => w.full_name)).toEqual(['Dua', 'Cyrus']);
    expect(a.weak[0].failed_subjects).toEqual(['Maths', 'English']);
  });

  it('compares by student', () => {
    const prev = [
      res('Ali', 70, 'pass', [sub('m', 70, true)]),
      res('Dua', 30, 'fail', [sub('m', 30, false)]),
      res('Eve', 99, 'pass', [sub('m', 99, true)]),
    ];
    const c = compareDemo(rs, prev, false);
    expect(c.matched).toBe(2);
    expect(c.improved).toBe(1);
    expect(c.declined).toBe(1);
    expect(c.risers[0].change).toBe(20);
    expect(c.fallers[0].change).toBe(-10);
    expect(compareDemo(rs, prev, true).previous.students).toBe(2);
  });
});

describe('ExamsDemoBackend analysis', () => {
  it('analyses a published exam and compares with another', () => {
    const d = new ExamsDemoBackend();
    const done = d
      .list('b-main', 'y-2627')
      .filter((e) => e.status === 'published' || e.status === 'locked');
    const a = d.analysis(done[0].id);
    expect(a.overview.students).toBeGreaterThan(0);
    expect(a.subjects.length).toBeGreaterThan(0);
    expect(a.compare_options.map((o) => o.id)).toContain(done[1].id);
    const c = d.analysis(done[0].id, { compare_exam_id: done[1].id, class_id: a.classes[0].id });
    expect(c.compare?.matched).toBeGreaterThan(0);
    expect(c.overview.students).toBeLessThan(a.overview.students);
    expect(() => d.analysis(done[0].id, { compare_exam_id: 'nope' })).toThrow();
  });
});
