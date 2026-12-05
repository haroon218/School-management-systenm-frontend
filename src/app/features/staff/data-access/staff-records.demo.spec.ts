import { HttpErrorResponse } from '@angular/common/http';
import { StaffDemoBackend } from './staff.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

describe('StaffDemoBackend HR records', () => {
  it('closes the open contract, refuses overlaps and follows the current type', () => {
    const d = new StaffDemoBackend();
    const before = d.contracts('emp-2');
    expect(before.length).toBe(1);
    expect(before[0].end_date).toBeNull();
    d.saveContract('emp-2', null, { type: 'contract', start_date: '2025-01-01' });
    const after = d.contracts('emp-2');
    expect(after[0].type).toBe('contract');
    expect(after[1].end_date).toBe('2024-12-31');
    expect(d.get('emp-2').employment_type).toBe('contract');
    expect(
      code(() =>
        d.saveContract('emp-2', null, {
          type: 'visiting',
          start_date: '2024-06-01',
          end_date: '2024-07-01',
        }),
      ),
    ).toBe('contract_overlap');
  });

  it('records an exit, settles it and only undoes while pending', () => {
    const d = new StaffDemoBackend();
    d.recordExit('emp-3', { kind: 'termination', last_working_day: '2030-01-31' });
    expect(d.get('emp-3').status).toBe('terminated');
    expect(
      code(() => d.recordExit('emp-3', { kind: 'other', last_working_day: '2030-02-01' })),
    ).toBe('already_exited');
    expect(code(() => d.setStatus('emp-3', 'active'))).toBe('exit_recorded');
    d.settleExit('emp-3', 'settled', 'Paid');
    expect(code(() => d.undoExit('emp-3'))).toBe('exit_settled');
    d.settleExit('emp-3', 'pending');
    expect(d.undoExit('emp-3').status).toBe('active');
    expect(d.exit('emp-3')).toBeNull();
  });
});
