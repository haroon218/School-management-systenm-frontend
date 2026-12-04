import { nextSectionName } from '../pages/classes.page';
import {
  byClassOrder,
  checkCurriculum,
  parseMarks,
  teacherLoad,
  toCurriculumInput,
  toRows,
  type Assignment,
  type Curriculum,
  type CurriculumRow,
} from './academics.models';

const row = (p: Partial<CurriculumRow>): CurriculumRow => ({
  subject_id: 's1',
  subject_name: 'Maths',
  subject_code: 'MATH',
  periods: '',
  max: '',
  pass: '',
  optional: false,
  group: '',
  ...p,
});

describe('academics models', () => {
  it('parses marks with up to two decimals', () => {
    expect(parseMarks('')).toBeNull();
    expect(parseMarks(' 100 ')).toBe(100);
    expect(parseMarks('33.5')).toBe(33.5);
    expect(parseMarks('33.25')).toBe(33.25);
    expect(parseMarks('33.255')).toBeUndefined();
    expect(parseMarks('1001')).toBeUndefined();
    expect(parseMarks('-1')).toBeUndefined();
    expect(parseMarks('abc')).toBeUndefined();
  });

  it('validates the curriculum editor', () => {
    expect(checkCurriculum([row({ periods: '6', max: '100', pass: '40' })], [])).toEqual([]);
    expect(checkCurriculum([row({ max: '50', pass: '60' })], [])[0]).toMatch(/exceed/);
    expect(checkCurriculum([row({ pass: '40' })], [])[0]).toMatch(/max marks before/);
    expect(checkCurriculum([row({ max: '0' })], [])[0]).toMatch(/above 0/);
    expect(checkCurriculum([row({ periods: '61' })], [])[0]).toMatch(/0–60/);
    expect(checkCurriculum([row({ max: 'x' })], [])[0]).toMatch(/numbers/);
    const groups = [{ name: 'Lang', min: 1, max: 2 }];
    expect(checkCurriculum([row({ group: 'Lang' })], groups)[0]).toMatch(/more than its 1/);
    expect(checkCurriculum([], [{ name: 'A', min: 2, max: 1 }])[0]).toMatch(/min ≤ max/);
    expect(checkCurriculum([], [...groups, { name: 'lang', min: 0, max: 1 }])).toContain(
      'Two elective groups share a name.',
    );
  });

  it('round-trips a curriculum through the editor rows', () => {
    const c: Curriculum = {
      class_id: 'c',
      academic_year_id: 'y',
      elective_groups: [
        { id: 'g1', name: 'Lang', min_choices: 1, max_choices: 1 },
        { id: 'g2', name: 'Unused', min_choices: 0, max_choices: 1 },
      ],
      subjects: [
        {
          id: 'x2',
          subject_id: 'fre',
          subject_name: 'French',
          subject_code: 'FRE',
          subject_type: 'elective',
          periods_per_week: 4,
          max_marks: 100,
          pass_marks: 33.5,
          is_optional: true,
          elective_group_id: 'g1',
          sort: 2,
        },
        {
          id: 'x1',
          subject_id: 'eng',
          subject_name: 'English',
          subject_code: 'ENG',
          subject_type: 'core',
          periods_per_week: null,
          max_marks: null,
          pass_marks: null,
          is_optional: false,
          elective_group_id: null,
          sort: 1,
        },
      ],
    };
    const { rows, groups } = toRows(c);
    expect(rows.map((r) => r.subject_id)).toEqual(['eng', 'fre']);
    expect(rows[1]).toMatchObject({ periods: '4', max: '100', pass: '33.5', group: 'Lang' });
    const input = toCurriculumInput('y', rows, groups);
    expect(input.elective_groups).toEqual([{ name: 'Lang', min_choices: 1, max_choices: 1 }]);
    expect(input.subjects[0]).toEqual({
      subject_id: 'eng',
      periods_per_week: null,
      max_marks: null,
      pass_marks: null,
      is_optional: false,
      elective_group: null,
    });
    expect(input.subjects[1]).toMatchObject({
      pass_marks: 33.5,
      is_optional: true,
      elective_group: 'Lang',
    });
  });

  it('summarises teacher load busiest first', () => {
    const a = (emp: string, name: string, section: string): Assignment =>
      ({ employee_id: emp, employee_name: name, section_id: section }) as Assignment;
    expect(
      teacherLoad([
        a('t1', 'Bo', 's1'),
        a('t2', 'Al', 's1'),
        a('t2', 'Al', 's1'),
        a('t2', 'Al', 's2'),
      ]),
    ).toEqual([
      { employee_id: 't2', name: 'Al', subjects: 3, sections: 2 },
      { employee_id: 't1', name: 'Bo', subjects: 1, sections: 1 },
    ]);
  });

  it('orders classes by sort then natural name, and suggests section letters', () => {
    const cls = [
      { sort: 0, name: 'Class 10' },
      { sort: 0, name: 'Class 2' },
      { sort: -1, name: 'Nursery' },
    ];
    expect([...cls].sort(byClassOrder).map((c) => c.name)).toEqual([
      'Nursery',
      'Class 2',
      'Class 10',
    ]);
    expect(nextSectionName([])).toBe('A');
    expect(nextSectionName(['a', 'B', 'D'])).toBe('C');
  });
});
