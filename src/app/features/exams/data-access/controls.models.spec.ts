import { describe, expect, it } from 'vitest';
import {
  csvRows,
  markTemplateCsv,
  mergeImport,
  type MarkSheet,
  moderationErrors,
  moderationLabel,
  parseMarkCsv,
  type SheetProgress,
  sheetsByTeacher,
  type StudentMark,
} from './exams.models';

const student = (n: number, over: Partial<StudentMark> = {}): StudentMark => ({
  enrollment_id: `e${n}`,
  student_id: `s${n}`,
  full_name: `Student ${n}`,
  admission_no: `ADM-${n}`,
  roll_no: String(n),
  enrollment_status: 'active',
  entered: false,
  marks_obtained: null,
  component_marks: null,
  grade: '',
  percentage: null,
  passed: null,
  is_absent: false,
  is_exempt: false,
  absence_reason: '',
  remarks: '',
  version: 0,
  ...over,
});

const sheet = (over: Partial<MarkSheet['paper']> = {}): MarkSheet =>
  ({
    exam: { id: 'x', name: 'Final', status: 'marks_entry' },
    paper: {
      id: 'p',
      class_id: 'c',
      class_name: 'Class 4',
      subject_id: 's',
      subject_name: 'Science',
      assessment_mode: 'marks',
      date: null,
      max_marks: 50,
      pass_marks: 17,
      components: [],
      ...over,
    },
    section: { id: 'sec', name: 'A' },
    grades: [
      {
        min_percent: 50,
        max_percent: 100,
        grade: 'P',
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
    ],
    students: [student(1), student(2), student(3)],
  }) as unknown as MarkSheet;

describe('mark file import', () => {
  it('splits CSV with quotes, semicolons and a BOM', () => {
    expect(csvRows('﻿a,"b, c","d ""e"""\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
    expect(csvRows('roll;marks\n1;4,5')).toEqual([
      ['roll', 'marks'],
      ['1', '4,5'],
    ]);
  });

  it('matches by admission no, then roll no, and reads absence codes', () => {
    const p = parseMarkCsv(
      'Admission no,Roll no,Student,Marks (out of 50),Remarks\n' +
        'adm-1,,Student 1,42.5,Good\n' +
        ',2,,M,\n' +
        ',3,,E,\n',
      sheet(),
    );
    expect(p.problems).toEqual([]);
    expect(p.matched).toBe(3);
    expect(p.records[0]).toMatchObject({
      enrollment_id: 'e1',
      marks_obtained: 42.5,
      remarks: 'Good',
    });
    expect(p.records[1]).toMatchObject({ is_absent: true, absence_reason: 'medical' });
    expect(p.records[2]).toMatchObject({ is_exempt: true });
  });

  it('reports unmatched, duplicate, out-of-range and non-numeric rows', () => {
    const p = parseMarkCsv('Roll no,Marks\n1,40\n1,41\n9,10\n2,60\n3,abc\n\n', sheet());
    expect(p.matched).toBe(1);
    expect(p.unmatched).toBe(1);
    expect(p.problems.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    expect(p.problems[0].message).toContain('row 2');
  });

  it('needs a key column and a marks column', () => {
    expect(parseMarkCsv('Name,Marks\nA,1', sheet()).problems[0].message).toContain('Admission no');
    expect(parseMarkCsv('Roll no,Notes\n1,x', sheet()).problems[0].message).toContain('marks');
  });

  it('reads one column per part', () => {
    const s = sheet({
      components: [
        { code: 'th', name: 'Theory', max: 40 },
        { code: 'pr', name: 'Practical', max: 10 },
      ],
    } as Partial<MarkSheet['paper']>);
    const p = parseMarkCsv('Roll no,Theory (out of 40),PR\n1,30,8\n2,,\n', s);
    expect(p.records).toEqual([
      expect.objectContaining({ enrollment_id: 'e1', component_marks: { th: 30, pr: 8 } }),
    ]);
    expect(p.blank).toBe(1);
  });

  it('round-trips its own template', () => {
    const s = sheet();
    s.students[0] = student(1, { entered: true, marks_obtained: 33 });
    s.students[1] = student(2, { entered: true, is_absent: true, absence_reason: 'leave' });
    const p = parseMarkCsv(markTemplateCsv(s), s);
    expect(p.problems).toEqual([]);
    expect(p.records.map((r) => r.marks_obtained ?? r.absence_reason)).toEqual([33, 'leave']);
    expect(p.blank).toBe(1);
  });

  it('merges imported rows over the grid', () => {
    const cur = {
      e1: { enrollment_id: 'e1', is_absent: false, is_exempt: false, marks_obtained: 1 },
    };
    const out = mergeImport(cur, [
      { enrollment_id: 'e1', is_absent: true, is_exempt: false },
      { enrollment_id: 'e2', is_absent: false, is_exempt: false, marks_obtained: 5 },
    ]);
    expect(out['e1'].is_absent).toBe(true);
    expect(out['e2'].marks_obtained).toBe(5);
    expect(cur.e1.is_absent).toBe(false);
  });
});

describe('moderation', () => {
  const base = {
    section_id: null,
    component: '',
    method: 'add' as const,
    value: 3,
    cap: null,
    only_below: null,
    reason: 'Q4 out of syllabus',
  };

  it('describes a moderation in one line', () => {
    expect(moderationLabel({ ...base, only_below: 17, cap: 17 })).toBe(
      '+3 marks for marks below 17, capped at 17',
    );
    expect(moderationLabel({ ...base, method: 'scale', value: 1.1 })).toBe('×1.1 (+10%)');
    expect(moderationLabel({ ...base, value: -1 })).toBe('-1 mark');
  });

  it('checks the input like the API', () => {
    expect(moderationErrors(base, 50, [], false)).toEqual({});
    expect(moderationErrors({ ...base, value: 0, reason: '' }, 50, [], false)).toMatchObject({
      value: expect.any(String),
      reason: expect.any(String),
    });
    expect(
      moderationErrors({ ...base, method: 'scale', value: 3 }, 50, [], false).value,
    ).toBeTruthy();
    expect(moderationErrors({ ...base, cap: 60 }, 50, [], false).cap).toBeTruthy();
    expect(moderationErrors({ ...base, only_below: NaN }, 50, [], false).only_below).toBeTruthy();
    expect(
      moderationErrors(base, 50, [{ code: 'th', name: 'Theory', max: 40 }], false).component,
    ).toBeTruthy();
    expect(moderationErrors(base, 50, [], true).method).toBeTruthy();
  });
});

describe('sheets by teacher', () => {
  const sp = (teacher: string, status: SheetProgress['status'], overdue = false) =>
    ({ teacher_name: teacher, status, overdue }) as SheetProgress;

  it('puts teachers with overdue sheets first, then the furthest behind', () => {
    const out = sheetsByTeacher([
      sp('Ali', 'submitted'),
      sp('Sara', 'draft'),
      sp('Sara', 'approved'),
      sp('Omar', 'draft', true),
      sp('', 'draft'),
    ]);
    expect(out.map((t) => t.teacher)).toEqual(['Omar', 'No teacher assigned', 'Sara', 'Ali']);
    expect(out[2]).toMatchObject({ total: 2, done: 1, overdue: 0 });
  });
});
