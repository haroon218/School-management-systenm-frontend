import { LeaveDemoBackend } from './leave.demo';
import { leaveDates } from './leave-dates';
import { daysLabel, isHalfStep, type LeaveBalance, usedPct } from './leave.models';

describe('leave models', () => {
  it('labels days', () => {
    expect(daysLabel(0.5)).toBe('½ day');
    expect(daysLabel(1)).toBe('1 day');
    expect(daysLabel(2.5)).toBe('2.5 days');
  });

  it('accepts only half-day steps', () => {
    expect(isHalfStep(0)).toBe(true);
    expect(isHalfStep(3.5)).toBe(true);
    expect(isHalfStep(1.25)).toBe(false);
    expect(isHalfStep(-1)).toBe(false);
    expect(isHalfStep('2')).toBe(false);
  });

  it('meters paid balances only', () => {
    const b: LeaveBalance = {
      leave_type_id: 'x',
      name: 'Casual',
      code: 'CL',
      is_paid: true,
      allocated: 8,
      carried: 2,
      used: 3,
      pending: 2,
      remaining: 5,
    };
    expect(usedPct(b)).toBe(50);
    expect(usedPct({ ...b, is_paid: false, remaining: null })).toBe(0);
  });

  it('formats date ranges', () => {
    expect(leaveDates({ from_date: '2027-03-01', to_date: '2027-03-01', half_day: true })).toMatch(
      /half day/,
    );
    expect(
      leaveDates({ from_date: '2027-03-01', to_date: '2027-03-03', half_day: false }),
    ).toContain('–');
  });
});

describe('LeaveDemoBackend', () => {
  it('counts working days, holds pending against the balance and refuses overlaps', () => {
    const d = new LeaveDemoBackend();
    // 2027-03-01 is a Monday; the 7th is a Sunday.
    const r = d.apply(
      { leave_type_id: 'lt-sl', from_date: '2027-03-01', to_date: '2027-03-07', half_day: false },
      false,
    );
    expect(r.days).toBe(6);
    expect(d.my(2027).balances.find((b) => b.code === 'SL')!.remaining).toBe(2);
    expect(() =>
      d.apply(
        { leave_type_id: 'lt-cl', from_date: '2027-03-03', to_date: '2027-03-03', half_day: false },
        false,
      ),
    ).toThrow();
    expect(() =>
      d.apply(
        { leave_type_id: 'lt-sl', from_date: '2027-04-05', to_date: '2027-04-07', half_day: false },
        false,
      ),
    ).toThrow();
  });

  it('blocks self-approval and returns days on cancel', () => {
    const d = new LeaveDemoBackend();
    const mine = d.apply(
      { leave_type_id: 'lt-cl', from_date: '2027-05-03', to_date: '2027-05-03', half_day: true },
      false,
    );
    expect(mine.days).toBe(0.5);
    expect(() => d.decide(mine.id, true)).toThrow();
    const theirs = d.apply(
      {
        employee_id: 'emp-2',
        leave_type_id: 'lt-cl',
        from_date: '2027-05-03',
        to_date: '2027-05-04',
        half_day: false,
      },
      true,
    );
    d.decide(theirs.id, true);
    expect(d.balancesFor('emp-2', 2027).find((b) => b.code === 'CL')!.used).toBe(2);
    d.cancel(theirs.id);
    expect(d.balancesFor('emp-2', 2027).find((b) => b.code === 'CL')!.used).toBe(0);
    expect(() => d.cancel(theirs.id)).toThrow();
  });
});
