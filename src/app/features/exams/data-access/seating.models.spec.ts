import { describe, expect, it } from 'vitest';
import {
  arrangeSeats,
  defaultGrid,
  doorList,
  type Seat,
  seatGrid,
  sessionErrors,
  sessionOf,
  tintFor,
  usableSeats,
} from './seating.models';

const seat = (over: Partial<Seat>): Seat => ({
  seat_no: 1,
  row: 1,
  col: 1,
  enrollment_id: 'e',
  student_id: 's',
  full_name: 'A',
  admission_no: 'A1',
  roll_no: '1',
  class_id: 'c1',
  class_name: 'Grade 6',
  section_name: 'A',
  ...over,
});

describe('sessionErrors', () => {
  it('accepts two clean sessions', () => {
    expect(
      sessionErrors([
        { name: 'Morning', start: '09:00', end: '11:00' },
        { name: 'Afternoon', start: '12:00', end: '14:00' },
      ]),
    ).toEqual({});
  });
  it('flags blank, duplicate, bad time and overlap rows', () => {
    const errs = sessionErrors([
      { name: 'Morning', start: '09:00', end: '11:00' },
      { name: 'morning', start: '12:00', end: '13:00' },
      { name: '', start: '12:00', end: '13:00' },
      { name: 'Late', start: '14:00', end: '13:00' },
      { name: 'Mid', start: '10:00', end: '12:00' },
    ]);
    expect(errs[1]).toContain('Two sessions');
    expect(errs[2]).toContain('Name');
    expect(errs[3]).toContain('end after');
    expect(errs[4]).toBeTruthy();
  });
  it('matches a paper to its session', () => {
    const s = [{ name: 'Morning', start: '09:00', end: '11:00' }];
    expect(sessionOf(s, '09:00', '11:00')?.name).toBe('Morning');
    expect(sessionOf(s, '09:00', '12:00')).toBeUndefined();
  });
});

describe('grids', () => {
  it('suggests a grid from capacity', () => {
    expect(defaultGrid(null)).toEqual({ rows: 5, cols: 6 });
    expect(defaultGrid(40)).toEqual({ rows: 7, cols: 6 });
    expect(defaultGrid(20)).toEqual({ rows: 5, cols: 4 });
    expect(defaultGrid(5)).toEqual({ rows: 3, cols: 2 });
  });
  it('skips even columns with gaps', () => {
    expect(usableSeats(2, 3, false)).toHaveLength(6);
    expect(usableSeats(2, 3, true).map(([, c]) => c)).toEqual([1, 1, 3, 3]);
  });
});

describe('arrangeSeats', () => {
  const studs = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: 'a' + i, class_id: 'A' })),
    ...Array.from({ length: 4 }, (_, i) => ({ id: 'b' + i, class_id: 'B' })),
  ];
  it('alternates classes by column when mixing', () => {
    const { placed, short } = arrangeSeats([{ id: 'r', rows: 2, cols: 4 }], studs, true, false);
    expect(short).toBe(0);
    const byCol = (c: number) => placed.filter((p) => p.col === c).map((p) => p.student.class_id);
    expect(byCol(1)).toEqual(['A', 'A']);
    expect(byCol(2)).toEqual(['B', 'B']);
    expect(byCol(3)).toEqual(['A', 'A']);
  });
  it('reports students who do not fit', () => {
    const { placed, short } = arrangeSeats([{ id: 'r', rows: 2, cols: 2 }], studs, false, true);
    expect(placed).toHaveLength(2);
    expect(short).toBe(6);
    expect(placed.map((p) => p.seat_no)).toEqual([1, 3]);
  });
});

describe('room charts', () => {
  it('lays seats into a grid', () => {
    const g = seatGrid({ rows: 2, cols: 2, seats: [seat({ row: 2, col: 1, seat_no: 3 })] });
    expect(g[1][0]?.seat_no).toBe(3);
    expect(g[0][0]).toBeNull();
  });
  it('builds door lines per class and section', () => {
    const lines = doorList({
      seats: [
        seat({ roll_no: '10', seat_no: 5 }),
        seat({ roll_no: '2', seat_no: 1 }),
        seat({ class_id: 'c2', class_name: 'Grade 7', roll_no: '', seat_no: 2 }),
      ],
    });
    expect(lines).toEqual([
      { label: 'Grade 6 A', count: 2, rolls: '2–10', seats: '1–5' },
      { label: 'Grade 7 A', count: 1, rolls: '—', seats: '2' },
    ]);
  });
  it('tints classes in order', () => {
    expect(tintFor(['x', 'y'], 'y')).toBe('bg-success-soft');
    expect(tintFor(['x'], 'z')).toBe('bg-surface-2');
  });
});
