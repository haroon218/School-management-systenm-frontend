import { describe, expect, it } from 'vitest';
import {
  assignedTeacher,
  type BellSchedule,
  cellPeriod,
  clashText,
  type Conflict,
  conflictText,
  conflictsByCell,
  gridDays,
  gridRowCount,
  loadSummary,
  mainSchedule,
  scheduleErrors,
  slotKey,
  subjectCounts,
  weekDates,
} from './timetable.models';

const sched = (id: string, weekdays: number[], n: number): BellSchedule => ({
  id,
  branch_id: 'b',
  academic_year_id: 'y',
  name: id,
  weekdays,
  updated_at: '',
  periods: Array.from({ length: n }, (_, i) => ({
    id: `${id}-${i}`,
    name: `P${i + 1}`,
    start_time: `0${8 + i}:00`.slice(-5),
    end_time: `0${8 + i}:40`.slice(-5),
    is_break: false,
    sort: i,
  })),
});

describe('timetable models', () => {
  const regular = sched('reg', [1, 2, 3, 4], 7);
  const friday = sched('fri', [5], 5);

  it('lays out the week Monday first and aligns schedules by position', () => {
    expect(gridDays([friday, regular])).toEqual([1, 2, 3, 4, 5]);
    expect(mainSchedule([friday, regular])?.id).toBe('reg');
    expect(gridRowCount([friday, regular])).toBe(7);
    expect(cellPeriod([regular, friday], 5, 4)?.id).toBe('fri-4');
    expect(cellPeriod([regular, friday], 5, 6)).toBeUndefined();
    expect(cellPeriod([regular, friday], 0, 0)).toBeUndefined();
  });

  it('counts subjects and finds assigned teachers', () => {
    const slots = [
      { weekday: 1, period_id: 'a', subject_id: 's1', employee_id: null, room_id: null },
      { weekday: 2, period_id: 'a', subject_id: 's1', employee_id: null, room_id: null },
      { weekday: 3, period_id: 'a', subject_id: null, employee_id: 'e', room_id: null },
    ];
    expect(subjectCounts(slots).get('s1')).toBe(2);
    const as = [
      { section_id: 'x', subject_id: 's1', employee_id: 'e1' },
      { section_id: 'y', subject_id: 's1', employee_id: 'e2' },
    ];
    expect(assignedTeacher(as, 'y', 's1')).toBe('e2');
    expect(assignedTeacher(as, 'z', 's1')).toBeNull();
  });

  it('groups clashes by cell', () => {
    const c = {
      weekday: 1,
      period_id: 'p',
      kind: 'teacher' as const,
      other_section_id: 's',
      other_section_name: 'A',
      other_class_name: 'C1',
      other_period_name: 'P1',
    };
    const m = conflictsByCell([c, { ...c, kind: 'room' }]);
    expect(m.get(slotKey(1, 'p'))?.length).toBe(2);
  });

  it('maps a week to dates', () => {
    const d = weekDates('2026-11-30');
    expect(d[1]).toBe('2026-11-30');
    expect(d[0]).toBe('2026-12-06');
  });

  it('validates a schedule form', () => {
    expect(
      scheduleErrors({
        name: 'R',
        weekdays: [1],
        periods: [{ name: 'P1', start_time: '08:00', end_time: '08:40', is_break: false }],
      }),
    ).toEqual([]);
    const errs = scheduleErrors({
      name: ' ',
      weekdays: [],
      periods: [
        { name: 'P1', start_time: '08:00', end_time: '08:45', is_break: false },
        { name: 'P2', start_time: '08:30', end_time: '09:00', is_break: false },
        { name: 'P3', start_time: '10:00', end_time: '09:00', is_break: false },
      ],
    });
    expect(errs).toContain('Name the schedule.');
    expect(errs).toContain('Pick at least one day.');
    expect(errs).toContain('P2 overlaps P1.');
    expect(errs).toContain('P3 must end after it starts.');
  });
});

describe('teacher limits (5.12)', () => {
  const base: Conflict = {
    weekday: 1,
    period_id: 'p',
    kind: 'teacher',
    other_section_id: 's2',
    other_class_name: 'Grade 2',
    other_section_name: 'B',
    other_period_name: 'P3',
  } as Conflict;

  it('describes clashes and limit breaks', () => {
    expect(conflictText(base)).toBe('Teacher is busy with Grade 2 · B (P3)');
    expect(conflictText({ ...base, kind: 'room' })).toContain('Room is busy');
    const lim = { ...base, kind: 'max_periods', other_section_id: null, detail: 'Over 4 a day.' };
    expect(conflictText(lim as Conflict)).toBe('Over 4 a day.');
    expect(conflictText({ ...lim, detail: undefined } as Conflict)).toContain('limit');
  });

  it('counts clashes by kind', () => {
    expect(clashText([])).toBe('');
    expect(clashText([base])).toBe('1 clash with other sections');
    expect(clashText([base, base, { ...base, kind: 'unavailable' } as Conflict])).toBe(
      '2 clashes with other sections · 1 teacher limit broken',
    );
  });

  it('summarises a teacher’s week against their maximum', () => {
    const load = [0, 4, 5, 3, 0, 2, 0];
    expect(loadSummary({ load, max_periods_per_day: null })).toEqual({
      week: 14,
      peak: 5,
      over: false,
    });
    expect(loadSummary({ load, max_periods_per_day: 4 }).over).toBe(true);
    expect(loadSummary({ load, max_periods_per_day: 5 }).over).toBe(false);
  });
});
