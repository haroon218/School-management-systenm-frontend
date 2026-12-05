import { describe, expect, it } from 'vitest';
import {
  byDate,
  coverageOf,
  unitOptions,
  unitStatus,
  weekStart,
  type SyllabusUnit,
} from './plans.models';

const u = (id: string, extra: Partial<SyllabusUnit> = {}): SyllabusUnit => ({
  id,
  parent_id: null,
  title: id,
  sort: 0,
  planned_periods: null,
  plan_count: 0,
  done_periods: 0,
  last_done: null,
  topics: [],
  ...extra,
});

describe('plans models', () => {
  it('finds the Monday of a week', () => {
    expect(weekStart('2026-12-05')).toBe('2026-11-30'); // Saturday
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
  });

  it('groups plans by date', () => {
    const g = byDate([
      { planned_date: '2026-12-01', id: 'a' },
      { planned_date: '2026-12-01', id: 'b' },
      { planned_date: '2026-12-03', id: 'c' },
    ]);
    expect(g.map((d) => [d.date, d.plans.length])).toEqual([
      ['2026-12-01', 2],
      ['2026-12-03', 1],
    ]);
  });

  it('lists units with their topics indented', () => {
    const units = [u('A', { topics: [u('a1', { parent_id: 'A' })] }), u('B')];
    expect(unitOptions(units).map((o) => o.label)).toEqual(['A', '— a1', 'B']);
  });

  it('works out coverage like the API', () => {
    const units = [
      u('Numbers', {
        topics: [u('n1', { planned_periods: 4, done_periods: 2 }), u('n2', { planned_periods: 3 })],
      }),
      u('Shapes', { planned_periods: 5, done_periods: 1 }),
      u('Measures', { planned_periods: 2, topics: [u('m1', { planned_periods: 9 })] }),
    ];
    expect(coverageOf(units)).toEqual({
      topics: 4,
      covered: 2,
      planned: 7 + 5 + 2,
      done: 3,
      percent: 50,
    });
    expect(coverageOf([])).toEqual({ topics: 0, covered: 0, planned: 0, done: 0, percent: 0 });
  });

  it('derives a unit’s status from its topics', () => {
    const none = () => 0;
    const plannedOn = (ids: string[]) => (id: string) => (ids.includes(id) ? 1 : 0);
    expect(unitStatus(u('x', { done_periods: 1 }), none)).toBe('covered');
    expect(unitStatus(u('x'), plannedOn(['x']))).toBe('planned');
    expect(unitStatus(u('x'), none)).toBe('not_started');
    const parent = (t: SyllabusUnit[], extra: Partial<SyllabusUnit> = {}) =>
      u('p', { topics: t, ...extra });
    expect(
      unitStatus(parent([u('a', { done_periods: 1 }), u('b', { done_periods: 2 })]), none),
    ).toBe('covered');
    expect(unitStatus(parent([u('a', { done_periods: 1 }), u('b')]), none)).toBe('in_progress');
    expect(unitStatus(parent([u('a'), u('b')], { done_periods: 1 }), none)).toBe('in_progress');
    expect(unitStatus(parent([u('a'), u('b')]), plannedOn(['b']))).toBe('planned');
    expect(unitStatus(parent([u('a')]), none)).toBe('not_started');
  });
});
