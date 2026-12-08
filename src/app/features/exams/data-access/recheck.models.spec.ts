import { feeToMinor } from '../components/recheck-window.dialog';
import { RechecksDemo } from './recheck.demo';
import {
  changeText,
  isLive,
  markText,
  type Recheck,
  resolveBody,
  resolveErrors,
  windowLine,
} from './recheck.models';
import type { StudentResult } from './results.models';

const base = {
  assessment_mode: 'marks' as const,
  max_marks: 100,
  marks_before: 48,
  grade_before: '',
};
const money = (m: number) => `Rs ${m / 100}`;

describe('recheck models', () => {
  it('tells live requests from decided ones', () => {
    expect(isLive('pending')).toBe(true);
    expect(isLive('in_review')).toBe(true);
    expect(isLive('changed')).toBe(false);
    expect(isLive('cancelled')).toBe(false);
  });

  it('writes marks, grades and changes', () => {
    expect(markText(48, '', 100)).toBe('48 / 100');
    expect(markText(null, 'B', 0)).toBe('B');
    expect(markText(null, '', 100)).toBe('—');
    const r = { ...base, status: 'changed', marks_after: 53, grade_after: '' } as Recheck;
    expect(changeText(r)).toBe('48 / 100 → 53 / 100');
    expect(changeText({ ...r, status: 'pending' })).toBe('48 / 100');
  });

  it('describes the window', () => {
    expect(windowLine(null, money)).toBe('Rechecks not offered');
    expect(
      windowLine({ until: '2026-12-20', fee_minor: 50000, open: true, pending: 0 }, money),
    ).toBe('Open until 2026-12-20, Rs 500 per paper');
    expect(windowLine({ until: '2026-12-01', fee_minor: 0, open: false, pending: 0 }, money)).toBe(
      'Closed — was open until 2026-12-01, free',
    );
  });

  it('validates a decision', () => {
    expect(resolveErrors({ outcome: 'rejected', note: ' ' }, base)['note']).toBeTruthy();
    expect(resolveErrors({ outcome: 'unchanged', note: '' }, base)).toEqual({});
    expect(
      resolveErrors({ outcome: 'changed', note: '', marks_obtained: 48 }, base)['mark'],
    ).toContain('Same as before');
    expect(
      resolveErrors({ outcome: 'changed', note: '', marks_obtained: 101 }, base)['mark'],
    ).toContain('0 to 100');
    expect(
      resolveErrors({ outcome: 'changed', note: '', marks_obtained: 50.555 }, base)['mark'],
    ).toContain('two decimals');
    expect(
      resolveErrors({ outcome: 'changed', note: '', marks_obtained: null }, base)['mark'],
    ).toBeTruthy();
    expect(resolveErrors({ outcome: 'changed', note: '', marks_obtained: 52.5 }, base)).toEqual({});
    const graded = {
      ...base,
      assessment_mode: 'grade' as const,
      marks_before: null,
      grade_before: 'B',
    };
    expect(
      resolveErrors({ outcome: 'changed', note: '', grade: 'B' }, graded)['mark'],
    ).toBeTruthy();
    expect(resolveErrors({ outcome: 'changed', note: '', grade: 'A' }, graded)).toEqual({});
  });

  it('sends marks only for a change', () => {
    expect(
      resolveBody({ outcome: 'unchanged', note: ' ok ', marks_obtained: 50 }, 'marks'),
    ).toEqual({
      outcome: 'unchanged',
      note: 'ok',
    });
    expect(resolveBody({ outcome: 'changed', note: '', marks_obtained: 50 }, 'marks')).toEqual({
      outcome: 'changed',
      note: '',
      marks_obtained: 50,
    });
    expect(resolveBody({ outcome: 'changed', note: '', grade: ' A ' }, 'grade')).toEqual({
      outcome: 'changed',
      note: '',
      grade: 'A',
    });
  });

  it('reads a fee typed in major units', () => {
    expect(feeToMinor('')).toBe(0);
    expect(feeToMinor('500')).toBe(50000);
    expect(feeToMinor('12.5')).toBe(1250);
    expect(feeToMinor('12.555')).toBeNull();
    expect(feeToMinor('-1')).toBeNull();
    expect(feeToMinor('2000000')).toBeNull();
  });
});

describe('RechecksDemo', () => {
  const result = (i: number): StudentResult =>
    ({
      id: 'r' + i,
      enrollment_id: 'e' + i,
      student_id: 's' + i,
      full_name: 'Student ' + i,
      admission_no: 'A' + i,
      roll_no: String(i),
      class_name: 'Class 1',
      section_name: 'A',
      section_id: 'sec',
      subjects: [
        {
          subject_id: 'm',
          subject_name: 'Maths',
          mode: 'marks',
          status: 'sat',
          obtained: 40 + i,
          max: 100,
        },
      ],
    }) as unknown as StudentResult;

  it('lists, reviews and decides', () => {
    const d = new RechecksDemo('x', 'Unit test', [1, 2, 3, 4, 5].map(result));
    const open = d.list({ status: 'open' });
    expect(open.items.length).toBe(3);
    expect(open.counts.pending).toBe(2);
    expect(d.window('x').pending).toBe(3);
    const first = open.items.find((r) => r.status === 'pending')!;
    expect(d.review(first.id).status).toBe('in_review');
    expect(() => d.resolve(first.id, { outcome: 'rejected', note: '' })).toThrow();
    const out = d.resolve(first.id, { outcome: 'changed', note: 'Fixed', marks_obtained: 60 });
    expect(out.status).toBe('changed');
    expect(out.marks_after).toBe(60);
    expect(() => d.resolve(first.id, { outcome: 'unchanged', note: '' })).toThrow();
    expect(d.list({ status: 'closed' }).items.length).toBe(3);
  });

  it('opens and closes the window', () => {
    const d = new RechecksDemo('x', 'Unit test', []);
    expect(() => d.setWindow('x', 'marks_entry', '2099-01-01', 0)).toThrow();
    expect(d.setWindow('x', 'published', '2099-01-01', 100).open).toBe(true);
    expect(d.setWindow('x', 'published', null, 0).until).toBeNull();
  });
});
