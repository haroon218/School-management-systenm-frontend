import { describe, expect, it } from 'vitest';
import {
  type AdmitCards,
  type AdmitStudent,
  admitCounts,
  admitGroups,
  admitView,
  applyRelease,
} from './admit.models';

const st = (over: Partial<AdmitStudent>): AdmitStudent => ({
  enrollment_id: 'e1',
  student_id: 's1',
  full_name: 'A',
  admission_no: 'A1',
  roll_no: '1',
  class_id: 'c1',
  class_name: 'Class 1',
  section_id: 'x1',
  section_name: 'A',
  seat_no: 3,
  seat_room: 'Hall',
  has_photo: true,
  overdue_minor: 0,
  held: false,
  released: false,
  released_reason: '',
  ...over,
});

const list = [
  st({}),
  st({ enrollment_id: 'e2', overdue_minor: 5000, held: true, seat_no: 0 }),
  st({ enrollment_id: 'e3', section_id: 'x2', section_name: 'B', has_photo: false }),
  st({
    enrollment_id: 'e4',
    class_id: 'c2',
    class_name: 'Class 2',
    released: true,
    overdue_minor: 100,
  }),
];

describe('admit card views', () => {
  it('counts each view', () => {
    expect(admitCounts(list)).toEqual({ all: 4, held: 1, released: 1, unseated: 1, no_photo: 1 });
    expect(admitView(list, 'held').map((s) => s.enrollment_id)).toEqual(['e2']);
    expect(admitView(list, 'no_photo').map((s) => s.enrollment_id)).toEqual(['e3']);
  });
  it('groups by class and section for the print picker', () => {
    expect(admitGroups(list)).toEqual([
      {
        class_id: 'c1',
        class_name: 'Class 1',
        sections: [
          { id: 'x1', name: 'A', count: 2 },
          { id: 'x2', name: 'B', count: 1 },
        ],
      },
      { class_id: 'c2', class_name: 'Class 2', sections: [{ id: 'x1', name: 'A', count: 1 }] },
    ]);
  });
  it('releases and holds locally', () => {
    const cards: AdmitCards = {
      instructions: '',
      block_defaulters: true,
      ready: true,
      editable: true,
      held: 1,
      students: list,
    };
    const r = applyRelease(cards, ['e2'], true, 'Paying Friday');
    expect(r.held).toBe(0);
    expect(r.students[1]).toMatchObject({
      released: true,
      released_reason: 'Paying Friday',
      held: false,
    });
    const h = applyRelease(r, ['e2', 'e4'], false, '');
    expect(h.held).toBe(2);
    expect(h.students[3].released).toBe(false);
  });
});
