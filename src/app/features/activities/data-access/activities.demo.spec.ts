import { describe, expect, it } from 'vitest';
import { ActivitiesDemoBackend } from './activities.demo';
import { scheduleError, scheduleText, typeLabel } from './activities.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

const filter = { q: '', type: '', mine: false, archived: false };

describe('activities models', () => {
  it('formats and checks schedules', () => {
    expect(typeLabel('sport')).toBe('Sport');
    expect(scheduleText([{ weekday: 2, start: '15:00', end: '16:30' }])).toBe('Tue 15:00–16:30');
    expect(scheduleError([{ weekday: 1, start: '15:00', end: '14:00' }])).toMatch(/end after/);
    expect(
      scheduleError([
        { weekday: 1, start: '15:00', end: '16:00' },
        { weekday: 1, start: '15:30', end: '17:00' },
      ]),
    ).toMatch(/overlap/);
    expect(scheduleError([{ weekday: 1, start: '15:00', end: '16:00' }])).toBeNull();
  });
});

describe('ActivitiesDemoBackend', () => {
  it('bills a fee once and enforces capacity', () => {
    const d = new ActivitiesDemoBackend();
    const a = d.create({
      academic_year_id: 'ay-1',
      name: 'Chess',
      type: 'club',
      description: null,
      incharge_employee_id: 'emp-2',
      venue: null,
      schedule: [],
      capacity: 2,
      fee_minor: 50000,
    });
    expect(a.incharge_name).toBe('Sana Iqbal');
    expect(d.join(a.id, { student_ids: ['stu-1', 'stu-2'], role: null, waive_fee: false })).toEqual(
      {
        added: 2,
        billed: 2,
      },
    );
    expect(code(() => d.join(a.id, { student_ids: ['stu-3'], role: null, waive_fee: false }))).toBe(
      'activity_full',
    );
    const m = d.members(a.id, false).find((x) => x.student_id === 'stu-1')!;
    expect(code(() => d.removeMember(m.id))).toBe('member_billed');
    d.leave(m.id);
    expect(d.get(a.id).member_count).toBe(1);
    // Re-joining isn't billed again.
    expect(d.join(a.id, { student_ids: ['stu-1'], role: 'Captain', waive_fee: false }).billed).toBe(
      0,
    );
    expect(d.members(a.id, true)).toHaveLength(3);
    expect(code(() => d.remove(a.id))).toBe('has_members');
  });

  it('filters, archives and shows a family their memberships', () => {
    const d = new ActivitiesDemoBackend();
    expect(d.list({ ...filter, type: 'sport' }).map((a) => a.name)).toEqual(['Football']);
    d.setArchived('ac-1', true);
    expect(d.list(filter).map((a) => a.name)).toEqual(['Robotics']);
    expect(d.list({ ...filter, archived: true })).toHaveLength(2);
    expect(
      code(() => d.join('ac-1', { student_ids: ['stu-2'], role: null, waive_fee: false })),
    ).toBe('activity_archived');
    d.setArchived('ac-1', false);
    expect(d.myActivities('stu-1').map((m) => [m.name, m.role])).toEqual([['Football', 'Captain']]);
    expect(code(() => d.myActivities('stu-3'))).toBe('not_found');
    expect(code(() => d.create({ ...d.get('ac-2'), description: null, venue: null }))).toBe(
      'duplicate_name',
    );
  });
});
