import { describe, expect, it } from 'vitest';
import { addDays, todayIso } from '../ui/date-picker/date-utils';
import { ApprovalsDemo } from './approvals.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error?: { code?: string } }).error?.code;
  }
  return null;
};

describe('ApprovalsDemo', () => {
  it('lists setup, workflows and an inbox', () => {
    const d = new ApprovalsDemo();
    const s = d.setup();
    expect(s.types.find((t) => t.type === 'leave')?.has_days).toBe(true);
    expect(s.staff.length).toBeGreaterThan(1);
    expect(d.listWorkflows().length).toBeGreaterThan(0);
    const inbox = d.inbox();
    expect(inbox.waiting.every((r) => r.can_act)).toBe(true);
  });

  it('validates and saves workflows', () => {
    const d = new ApprovalsDemo();
    expect(
      code(() =>
        d.saveWorkflow(null, {
          request_type: 'bill',
          name: '',
          conditions: {},
          steps: [{ approver: 'manager' }],
        }),
      ),
    ).toBe('validation_failed');
    const w = d.saveWorkflow(null, {
      request_type: 'journal',
      name: 'Journals',
      conditions: {},
      steps: [{ approver: 'manager' }],
    });
    expect(d.listWorkflows().some((x) => x.id === w.id)).toBe(true);
    d.deleteWorkflow(w.id);
    expect(d.listWorkflows().some((x) => x.id === w.id)).toBe(false);
  });

  it('approves step by step and needs a reason to reject', () => {
    const d = new ApprovalsDemo();
    const r = d.inbox().waiting[0];
    expect(r).toBeTruthy();
    expect(code(() => d.act(r.id, false, ' '))).toBe('required');
    const after = d.act(r.id, true, '');
    expect(after.current_step > r.current_step || after.status === 'approved').toBe(true);
    expect(code(() => d.act('nope', true, ''))).toBe('not_found');
    expect(d.subject(r.request_type, r.subject_id).request?.id).toBe(r.id);
  });

  it('blocks acting on your own request', () => {
    const d = new ApprovalsDemo();
    const mine = d.inbox().mine[0];
    if (mine) expect(code(() => d.act(mine.id, true, ''))).toBe('own_request');
  });

  it('validates delegations and overlaps', () => {
    const d = new ApprovalsDemo();
    const staff = d.setup().staff;
    const other = staff[staff.length - 1].id;
    const today = todayIso();
    expect(code(() => d.addDelegation({ delegate_id: '', starts_on: today, ends_on: today }))).toBe(
      'required',
    );
    expect(
      code(() =>
        d.addDelegation({ delegate_id: other, starts_on: today, ends_on: addDays(today, 200) }),
      ),
    ).toBe('max');
    const start = addDays(today, 300);
    const del = d.addDelegation({
      delegate_id: other,
      starts_on: start,
      ends_on: addDays(start, 5),
    });
    expect(del.active).toBe(false);
    expect(
      code(() =>
        d.addDelegation({
          delegate_id: other,
          starts_on: addDays(start, 2),
          ends_on: addDays(start, 3),
        }),
      ),
    ).toBe('delegation_overlap');
    d.deleteDelegation(del.id);
    expect(d.listDelegations().some((x) => x.id === del.id)).toBe(false);
  });
});
