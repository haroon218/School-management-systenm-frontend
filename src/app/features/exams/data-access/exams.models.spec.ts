import { describe, expect, it } from 'vitest';
import {
  type Band,
  bandErrors,
  entryComplete,
  entryError,
  entryTotal,
  gradeFor,
  type MarkSheet,
  paperErrors,
  percent,
  sameEntry,
  sheetCounts,
  sheetMatrix,
  type SheetProgress,
} from './exams.models';

const bands: Band[] = [
  { min_percent: 80, max_percent: 100, grade: 'A', grade_point: null, remark: '', is_fail: false },
  {
    min_percent: 40,
    max_percent: 79.99,
    grade: 'B',
    grade_point: null,
    remark: '',
    is_fail: false,
  },
  { min_percent: 0, max_percent: 39.99, grade: 'F', grade_point: null, remark: '', is_fail: true },
];

const sheet = (over: Partial<MarkSheet['paper']> = {}): Pick<MarkSheet, 'paper' | 'grades'> => ({
  grades: bands,
  paper: {
    id: 'p',
    class_id: 'c',
    class_name: 'Class 4',
    subject_id: 's',
    subject_name: 'Science',
    assessment_mode: 'marks',
    date: null,
    max_marks: 100,
    pass_marks: 33,
    components: [],
    ...over,
  },
});

describe('exams models', () => {
  it('rounds percentages half up like the server', () => {
    expect(percent(61.5, 75)).toBe(82);
    expect(percent(1, 3)).toBe(33.33);
    expect(percent(2, 3)).toBe(66.67);
    expect(gradeFor(bands, 79.99)?.grade).toBe('B');
    expect(gradeFor(bands, 80)?.grade).toBe('A');
  });

  it('checks grading bands for gaps, overlaps and passes', () => {
    expect(bandErrors('grade', bands)).toEqual([]);
    expect(bandErrors('grade', [bands[0], bands[2]])[0]).toContain('No grade covers 40%–79.99%');
    expect(
      bandErrors('grade', [{ ...bands[0], min_percent: 70 }, bands[1], bands[2]])[0],
    ).toContain('overlap');
    expect(bandErrors('gpa', bands)[0]).toContain('grade point');
    expect(
      bandErrors(
        'grade',
        bands.map((b) => ({ ...b, is_fail: true })),
      ),
    ).toEqual(['At least one grade must be a pass.']);
  });

  it('checks a paper’s marks and components', () => {
    const base = {
      max_marks: 100,
      pass_marks: 33,
      components: [],
      start_time: '',
      end_time: '',
      date: null,
    };
    expect(paperErrors(base)).toEqual([]);
    expect(paperErrors({ ...base, pass_marks: 120 })).toHaveLength(1);
    expect(
      paperErrors({
        ...base,
        components: [
          { code: 'theory', name: 'Theory', max: 70 },
          { code: 'practical', name: 'Practical', max: 25 },
        ],
      })[0],
    ).toContain('add up to 95');
    expect(
      paperErrors({ ...base, start_time: '10:00', end_time: '09:00', date: '2026-09-14' }),
    ).toHaveLength(1);
    expect(paperErrors({ ...base, start_time: '09:00', end_time: '10:00' })[0]).toContain('date');
  });

  it('validates and totals grid entries', () => {
    const plain = sheet();
    expect(
      entryError(plain, {
        enrollment_id: 'e',
        marks_obtained: 101,
        is_absent: false,
        is_exempt: false,
      }),
    ).toContain('0 to 100');
    expect(
      entryError(plain, {
        enrollment_id: 'e',
        marks_obtained: 50.123,
        is_absent: false,
        is_exempt: false,
      }),
    ).toContain('two decimals');
    expect(
      entryError(plain, {
        enrollment_id: 'e',
        marks_obtained: 50.25,
        is_absent: false,
        is_exempt: false,
      }),
    ).toBeNull();
    const split = sheet({
      components: [
        { code: 'theory', name: 'Theory', max: 75 },
        { code: 'practical', name: 'Practical', max: 25 },
      ],
    });
    const e = {
      enrollment_id: 'e',
      component_marks: { theory: 61.5, practical: 20 },
      is_absent: false,
      is_exempt: false,
    };
    expect(entryError(split, e)).toBeNull();
    expect(entryTotal(split, e)).toBe(81.5);
    expect(entryError(split, { ...e, component_marks: { theory: 61.5 } })).toContain(
      'every component',
    );
    expect(entryError(split, { ...e, component_marks: { theory: 80, practical: 1 } })).toContain(
      'out of 75',
    );
    const graded = sheet({ assessment_mode: 'grade' });
    expect(
      entryError(graded, { enrollment_id: 'e', grade: 'Z', is_absent: false, is_exempt: false }),
    ).toContain('scale');
    expect(
      entryComplete(graded, { enrollment_id: 'e', grade: 'A', is_absent: false, is_exempt: false }),
    ).toBe(true);
    expect(entryComplete(plain, { enrollment_id: 'e', is_absent: true, is_exempt: false })).toBe(
      true,
    );
    expect(entryComplete(plain, { enrollment_id: 'e', is_absent: false, is_exempt: false })).toBe(
      false,
    );
  });

  it('compares entries ignoring empty vs missing', () => {
    expect(
      sameEntry(
        { enrollment_id: 'e', is_absent: false, is_exempt: false },
        {
          enrollment_id: 'e',
          marks_obtained: null,
          grade: '',
          remarks: ' ',
          is_absent: false,
          is_exempt: false,
        },
      ),
    ).toBe(true);
    expect(
      sameEntry(
        { enrollment_id: 'e', component_marks: { a: 1, b: 2 }, is_absent: false, is_exempt: false },
        { enrollment_id: 'e', component_marks: { b: 2, a: 1 }, is_absent: false, is_exempt: false },
      ),
    ).toBe(true);
  });

  it('builds the section × subject progress matrix', () => {
    const s = (sec: string, sub: string, status: SheetProgress['status']): SheetProgress => ({
      exam_id: 'x',
      exam_name: 'X',
      exam_status: 'marks_entry',
      paper_id: `p-${sub}`,
      class_id: 'c',
      class_name: 'Class 3',
      subject_id: sub,
      subject_name: sub.toUpperCase(),
      date: null,
      section_id: sec,
      section_name: sec.toUpperCase(),
      teacher_name: '',
      status,
      students: 10,
      entered: 10,
    });
    const list = [s('a', 'eng', 'approved'), s('a', 'mat', 'draft'), s('b', 'eng', 'submitted')];
    const m = sheetMatrix(list);
    expect(m.subjects.map((x) => x.id)).toEqual(['eng', 'mat']);
    expect(m.rows.map((r) => r.label)).toEqual(['Class 3 · A', 'Class 3 · B']);
    expect(m.rows[1].cells['mat']).toBeUndefined();
    expect(sheetCounts(list)).toEqual({ draft: 1, submitted: 1, approved: 1 });
  });
});
