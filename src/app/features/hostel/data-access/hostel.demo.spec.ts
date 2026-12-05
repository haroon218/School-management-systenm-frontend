import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { HostelDemoBackend } from './hostel.demo';
import { canCancel, hsError, occupancy, served } from './hostel.models';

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

  it('keeps a weekly menu and a visitor log', () => {
    const d = new HostelDemoBackend();
    expect(d.myMenu('stu-1')?.hostel_name).toBe('Iqbal House');
    const saved = d.setMenu('hs-1', [
      { weekday: 2, meal: 'dinner', items: ' Karahi   naan ' },
      { weekday: 2, meal: 'breakfast', items: 'Halwa puri' },
      { weekday: 3, meal: 'lunch', items: '  ' },
    ]);
    expect(saved.map((m) => m.meal)).toEqual(['breakfast', 'dinner']);
    expect(served(saved, 2, 'dinner')).toBe('Karahi naan');
    expect(
      code(() => d.logVisitor({ hostel_id: 'hs-1', student_id: 'stu-4', visitor_name: 'X' })),
    ).toBe('not_resident');
    const v = d.logVisitor({ hostel_id: 'hs-1', student_id: 'stu-1', visitor_name: 'Kamran' });
    expect(d.visitors({ inside: true }).length).toBe(2);
    d.visitorOut(v.id);
    expect(code(() => d.visitorOut(v.id))).toBe('already_out');
    expect(d.visitors({ date: todayIso() }).length).toBe(2);
  });

  it('runs out-passes from request to return', () => {
    const d = new HostelDemoBackend();
    expect(d.outpasses({ status: 'open' }).map((o) => o.id)).toEqual(['op-1', 'op-2']);
    expect(d.outpasses({}).find((o) => o.id === 'op-2')?.overdue).toBe(true);
    const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const input = { student_id: 'stu-1', reason: 'Dentist', out_at: at(1), expected_in_at: at(3) };
    const p = d.issueOutpass(input, true);
    expect(p.status).toBe('requested');
    expect(code(() => d.issueOutpass(input, false))).toBe('outpass_overlap');
    expect(code(() => d.stepOutpass(p.id, 'out'))).toBe('outpass_state');
    expect(d.stepOutpass(p.id, 'approve', 'Fine').status).toBe('approved');
    expect(d.stepOutpass(p.id, 'out').status).toBe('out');
    expect(code(() => d.stepOutpass(p.id, 'cancel'))).toBe('outpass_state');
    expect(d.stepOutpass(p.id, 'in').status).toBe('returned');
    expect(canCancel(d.stepOutpass('op-1', 'reject'))).toBe(false);
  });

  it('reads errors and occupancy', () => {
    expect(occupancy(3, 4)).toBe(75);
    expect(occupancy(0, 0)).toBe(0);
    expect(
      hsError(new HttpErrorResponse({ status: 422, error: { code: 'room_full', detail: 'x' } })),
    ).toContain('Every bed');
  });
});
