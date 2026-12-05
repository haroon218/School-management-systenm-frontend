import { describe, expect, it } from 'vitest';
import { HonoursDemoBackend } from './honours.demo';
import { houseSwatch, levelLabel, type AchievementInput } from './honours.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

const input = (over: Partial<AchievementInput> = {}): AchievementInput => ({
  student_id: 'stu-2',
  academic_year_id: 'year-1',
  title: 'Art competition',
  category: 'arts',
  level: 'district',
  position: '2nd',
  achieved_on: new Date().toISOString().slice(0, 10),
  show_on_report: true,
  ...over,
});

describe('HonoursDemoBackend', () => {
  it('records, edits and removes achievements', () => {
    const d = new HonoursDemoBackend();
    const a = d.create(input());
    expect(a.student_name).toBe('Noor Malik');
    expect(d.list({ student_id: 'stu-2' })).toHaveLength(1);
    expect(d.update(a.id, input({ position: 'Winner' })).position).toBe('Winner');
    expect(code(() => d.update(a.id, input({ student_id: 'stu-3' })))).toBe('validation_failed');
    expect(code(() => d.create(input({ achieved_on: '2999-01-01' })))).toBe('validation_failed');
    expect(d.list({ q: 'art', level: 'district' })).toHaveLength(1);
    d.remove(a.id);
    expect(d.list({ student_id: 'stu-2' })).toHaveLength(0);
  });

  it('ranks houses and only lets the giver take points back', () => {
    const d = new HonoursDemoBackend();
    const before = d.standings();
    expect(before.map((s) => s.rank)).toEqual([1, 1, 3]);
    expect(
      code(() =>
        d.awardPoints({
          academic_year_id: 'y',
          house_id: 'h-blue',
          points: 5,
          reason: 'x',
          student_id: 'stu-1',
        }),
      ),
    ).toBe('wrong_house');
    expect(
      code(() =>
        d.awardPoints({ academic_year_id: 'y', house_id: 'h-blue', points: 0, reason: 'x' }),
      ),
    ).toBe('validation_failed');
    const { id } = d.awardPoints({
      academic_year_id: 'y',
      house_id: 'h-green',
      points: 50,
      reason: 'Debate',
    });
    expect(d.standings()[0].name).toBe('Sir Syed');
    const others = d.log().find((p) => !p.can_remove)!;
    expect(code(() => d.removePoints(others.id))).toBe('not_your_points');
    d.removePoints(id);
    expect(d.log('h-green')).toHaveLength(1);
  });

  it('shows a family only their own child', () => {
    const d = new HonoursDemoBackend();
    expect(d.mine('stu-1').length).toBeGreaterThan(0);
    expect(code(() => d.mine('stu-2'))).toBe('not_found');
  });

  it('labels levels and colours houses', () => {
    expect(levelLabel('inter_school')).toBe('Inter-school');
    expect(houseSwatch('Red')).toBe('bg-danger');
    expect(houseSwatch('maroon')).toBe('bg-fg-subtle');
  });
});
