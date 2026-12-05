import {
  buildItems,
  defaultAction,
  fromSuggestion,
  overfull,
  tally,
  targetClass,
} from './promotion.models';
import type { PromoClass, PromoStudent } from './promotion.models';

const mid: PromoClass = {
  id: 'c5',
  name: 'Class 5',
  next_class_id: 'c6',
  active: 2,
  placed: 0,
  done: 0,
};
const last: PromoClass = {
  id: 'c10',
  name: 'Class 10',
  next_class_id: null,
  active: 1,
  placed: 0,
  done: 0,
};
const row = (id: string, placed = false): PromoStudent => ({
  enrollment_id: id,
  student_id: 's' + id,
  full_name: 'N ' + id,
  admission_no: 'A' + id,
  section_id: null,
  section_name: 'A',
  roll_no: '1',
  placed_in: placed ? 'Class 6 A' : '',
  already_placed: placed,
});

describe('promotion models', () => {
  it('defaults to promote, or graduate from the last class', () => {
    expect(defaultAction(mid)).toBe('promote');
    expect(defaultAction(last)).toBe('graduate');
    expect(targetClass(mid, 'promote')).toBe('c6');
    expect(targetClass(mid, 'detain')).toBe('c5');
    expect(targetClass(mid, 'leave')).toBeNull();
    expect(fromSuggestion(mid, 'review')).toBe('promote');
    expect(fromSuggestion(last, 'detain')).toBe('detain');
  });

  it('builds items, skipping placed rows, and tallies them', () => {
    const items = buildItems(mid, [row('1'), row('2'), row('3', true)], {
      '1': { action: 'promote', sectionId: 'x' },
      '2': { action: 'leave', sectionId: 'x' },
      '3': { action: 'promote', sectionId: 'x' },
    });
    expect(items).toEqual([
      { enrollment_id: '1', action: 'promote', class_id: 'c6', section_id: 'x' },
      { enrollment_id: '2', action: 'leave' },
    ]);
    expect(tally(items)).toEqual({ promote: 1, detain: 0, graduate: 0, leave: 1 });
  });

  it('flags sections the batch would overfill', () => {
    const secs = [
      { id: 'x', class_id: 'c6', name: 'A', capacity: 2, enrolled: 1 },
      { id: 'y', class_id: 'c6', name: 'B', capacity: null, enrolled: 50 },
    ];
    const items = [
      { enrollment_id: '1', action: 'promote' as const, section_id: 'x' },
      { enrollment_id: '2', action: 'promote' as const, section_id: 'x' },
      { enrollment_id: '3', action: 'promote' as const, section_id: 'y' },
    ];
    expect(overfull(secs, items).map((s) => s.id)).toEqual(['x']);
  });
});
