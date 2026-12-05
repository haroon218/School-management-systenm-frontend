import { describe, expect, it } from 'vitest';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { FrontOfficeDemoBackend } from './front-office.demo';
import type { GatePassInput } from './front-office.models';

const pass = (over: Partial<GatePassInput> = {}): GatePassInput => ({
  student_id: 'st-ali',
  guardian_id: 'g-raza',
  picked_by_name: null,
  picked_by_relation: null,
  picked_by_phone: null,
  picked_by_id_no: null,
  reason: 'Doctor',
  override_reason: null,
  ...over,
});

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

describe('FrontOfficeDemoBackend', () => {
  it('checks visitors in and out', () => {
    const d = new FrontOfficeDemoBackend();
    const inside = d.visitorList({ date: null }, true).length;
    const v = d.checkIn({
      branch_id: 'b-main',
      name: 'Zain Ali',
      phone: null,
      purpose: 'meeting',
      purpose_note: null,
      to_meet: null,
      employee_id: 'em-amina',
      id_proof: null,
      people: 2,
      badge_no: 'V-01',
      notes: null,
    });
    expect(v.to_meet).toBe('Amina Sheikh');
    expect(d.visitorList({ date: null }, true)).toHaveLength(inside + 1);
    expect(d.checkOut(v.id).out_at).not.toBeNull();
    expect(code(() => d.checkOut(v.id))).toBe('already_checked_out');
    expect(d.visitorList({ date: null }, true)).toHaveLength(inside);
  });

  it('issues a gate pass to someone on the pick-up list, filling in their details', () => {
    const d = new FrontOfficeDemoBackend();
    const p = d.issue(pass(), false);
    expect(p).toMatchObject({
      picked_by_name: 'Raza Ahmed',
      authorised: true,
      pass_no: 'GP-00003',
    });
    expect(d.pickups('st-ali').open_pass?.id).toBe(p.id);
    expect(code(() => d.issue(pass(), false))).toBe('already_out');
    d.returned(p.id);
    expect(d.pickups('st-ali').open_pass).toBeNull();
  });

  it('needs the override permission and a reason for anyone else', () => {
    const d = new FrontOfficeDemoBackend();
    const stranger = pass({
      guardian_id: null,
      picked_by_name: 'Cousin',
      picked_by_relation: 'Cousin',
    });
    expect(code(() => d.issue(stranger, false))).toBe('pickup_not_authorised');
    expect(code(() => d.issue(pass({ guardian_id: 'g-imran' }), false))).toBe(
      'pickup_not_authorised',
    );
    expect(code(() => d.issue(stranger, true))).toBe('validation_failed');
    const p = d.issue({ ...stranger, override_reason: 'Father called' }, true);
    expect(p).toMatchObject({ authorised: false, override_reason: 'Father called' });
  });

  it('hands over incoming post only, once', () => {
    const d = new FrontOfficeDemoBackend();
    const [incoming] = d.postList({ date: null }, 'in', true);
    expect(d.handOver(incoming.id, 'Principal').handed_over_to).toBe('Principal');
    expect(code(() => d.handOver(incoming.id, 'x'))).toBe('already_handed_over');
    const [out] = d.postList({ date: null }, 'out', false);
    expect(code(() => d.handOver(out.id, 'x'))).toBe('outgoing_post');
    expect(d.summary().post_pending).toBe(0);
  });

  it('tracks call follow-ups', () => {
    const d = new FrontOfficeDemoBackend();
    const due = d.callList({ date: null }, '', true);
    expect(due).toHaveLength(1);
    expect(d.followUp(due[0].id, true).follow_up_due).toBe(false);
    expect(d.callList({ date: null }, '', true)).toHaveLength(0);
    const c = d.logCall({
      branch_id: 'b-main',
      direction: 'in',
      name: 'Mr. Butt',
      phone: null,
      purpose: 'complaint',
      notes: null,
      duration_minutes: 5,
      follow_up_on: todayIso(),
    });
    expect(c.follow_up_due).toBe(true);
    expect(code(() => d.followUp(d.callList({ date: null }, 'vendor', false)[0].id, true))).toBe(
      'no_follow_up',
    );
  });
});
