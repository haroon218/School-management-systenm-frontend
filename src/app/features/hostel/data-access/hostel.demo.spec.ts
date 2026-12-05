import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { HostelDemoBackend } from './hostel.demo';
import { hsError, occupancy } from './hostel.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

const plus = (n: number) => {
  const d = new Date(todayIso() + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

describe('HostelDemoBackend', () => {
  it('counts beds and occupancy', () => {
    const d = new HostelDemoBackend();
    const iqbal = d.list().find((h) => h.name === 'Iqbal House')!;
    expect(iqbal.beds).toBe(9);
    expect(iqbal.occupied).toBe(2);
    expect(d.beds('rm-101').map((b) => b.student_name)).toEqual(['Ahmed Khan', 'Hamza Qureshi']);
  });

  it('places students by the hostel rules', () => {
    const d = new HostelDemoBackend();
    const base = { academic_year_id: 'y-2627', from_date: todayIso() };
    expect(code(() => d.allocate({ ...base, student_id: 'stu-2', room_id: 'rm-102' }))).toBe(
      'wrong_hostel',
    );
    expect(code(() => d.allocate({ ...base, student_id: 'stu-1', room_id: 'rm-102' }))).toBe(
      'already_allocated',
    );
    expect(
      code(() => d.allocate({ ...base, student_id: 'stu-2', room_id: 'rm-g1', bed_no: 1 })),
    ).toBe('bed_taken');
    const noor = d.allocate({ ...base, student_id: 'stu-2', room_id: 'rm-g1' });
    expect(noor.bed_no).toBe(2);
    expect(code(() => d.unallocate(noor.id))).toBe('already_started');
  });

  it('moves and checks out residents', () => {
    const d = new HostelDemoBackend();
    const moved = d.move('st-1', { room_id: 'rm-102', from_date: plus(1) });
    expect(moved.room_no).toBe('102');
    expect(d.allocations({ student_id: 'stu-1' })[0].to_date).toBe(todayIso());
    expect(
      code(() =>
        d.updateRoom('rm-101', { floor: 'Ground', room_no: '101', capacity: 1, fee_minor: 0 }),
      ),
    ).toBe('capacity_in_use');
    d.end('st-2', todayIso());
    expect(code(() => d.removeRoom('rm-101'))).toBe('room_in_use');
  });

  it('shows a family only their child', () => {
    const d = new HostelDemoBackend();
    expect(d.mine('stu-1')[0].warden_name).toBe('Bilal Ahmed');
    expect(code(() => d.mine('stu-3'))).toBe('not_found');
  });

  it('reads errors and occupancy', () => {
    expect(occupancy(3, 4)).toBe(75);
    expect(occupancy(0, 0)).toBe(0);
    expect(
      hsError(new HttpErrorResponse({ status: 422, error: { code: 'room_full', detail: 'x' } })),
    ).toContain('Every bed');
  });
});
