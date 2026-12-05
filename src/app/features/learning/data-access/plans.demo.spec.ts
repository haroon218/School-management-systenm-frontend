import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { PlansDemoBackend } from './plans.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};

describe('PlansDemoBackend', () => {
  let d: PlansDemoBackend;
  beforeEach(() => (d = new PlansDemoBackend()));

  it('shows a section’s coverage of the seeded syllabus', () => {
    const s = d.syllabus('cls-5', 'sub-math', 'sec-5a');
    expect(s.units.map((u) => u.title)).toEqual(['Numbers', 'Fractions', 'Shapes and space']);
    expect([s.topic_count, s.covered_count, s.percent, s.planned_periods]).toEqual([5, 2, 40, 20]);
    expect(s.units.map((u) => u.status)).toEqual(['covered', 'planned', 'not_started']);
    const plain = d.syllabus('cls-5', 'sub-math');
    expect(plain.units[0].status).toBeUndefined();
    expect(plain.covered_count).toBe(0);

    const c = d.coverage({ section_id: 'sec-5a', subject_id: 'sub-math' })[0];
    expect([c.covered, c.topics, c.done_periods, c.overdue, c.upcoming]).toEqual([2, 5, 3, 1, 2]);
  });

  it('edits the syllabus: topics one level deep, reordering, deleting unused units', () => {
    const unit = d.addUnit({ class_id: 'cls-5', subject_id: 'sub-math', title: 'Data' });
    const topic = d.addUnit({
      class_id: 'cls-5',
      subject_id: 'sub-math',
      title: 'Tally charts',
      parent_id: unit.id,
    });
    expect(
      code(() =>
        d.addUnit({ class_id: 'cls-5', subject_id: 'sub-math', title: 'x', parent_id: topic.id }),
      ),
    ).toBe('too_deep');
    d.moveUnit(unit.id, -1);
    expect(
      d
        .syllabus('cls-5', 'sub-math')
        .units.map((u) => u.title)
        .slice(-2),
    ).toEqual(['Data', 'Shapes and space']);
    const numbers = d.syllabus('cls-5', 'sub-math').units[0];
    expect(code(() => d.removeUnit(numbers.id))).toBe('unit_in_use');
    d.removeUnit(unit.id);
    expect(d.syllabus('cls-5', 'sub-math').units).toHaveLength(3);
    expect(code(() => d.copy('cls-5', 'sub-math'))).toBe('syllabus_not_empty');
    expect(code(() => d.copy('cls-5', 'sub-sci'))).toBe('nothing_to_copy');
  });

  it('plans lessons and marks them done, not before their date', () => {
    const today = todayIso();
    const week = d.planList({ section_id: 'sec-5a', subject_id: 'sub-math' });
    expect(week.filter((p) => p.overdue).map((p) => p.title)).toEqual(['Place value games']);
    const shapes = d.syllabus('cls-5', 'sub-math').units[2];
    const p = d.savePlan(null, {
      section_id: 'sec-5a',
      subject_id: 'sub-math',
      syllabus_unit_id: shapes.id,
      planned_date: addDays(today, 1),
      periods: 2,
      title: 'Shapes around us',
    });
    expect(code(() => d.setStatus(p.id, 'done'))).toBe('future_lesson');
    d.savePlan(p.id, {
      ...p,
      syllabus_unit_id: shapes.id,
      objectives: undefined,
      content: undefined,
      resources: undefined,
      planned_date: today,
    });
    expect(d.setStatus(p.id, 'done', 'Fun.').reflection).toBe('Fun.');
    expect(code(() => d.removePlan(p.id))).toBe('plan_done');
    expect(d.syllabus('cls-5', 'sub-math', 'sec-5a').covered_count).toBe(3);
    d.setStatus(p.id, 'planned');
    d.removePlan(p.id);
    expect(
      code(() =>
        d.savePlan(null, {
          section_id: 'sec-5a',
          subject_id: 'sub-eng',
          syllabus_unit_id: shapes.id,
          planned_date: today,
          periods: 1,
          title: 'x',
        }),
      ),
    ).toBe('validation_failed');
  });
});
