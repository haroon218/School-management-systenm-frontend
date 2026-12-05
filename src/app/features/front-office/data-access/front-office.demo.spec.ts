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

  it('works a complaint through to closed', () => {
    const d = new FrontOfficeDemoBackend();
    const c = d.logComplaint({
      branch_id: 'b-main',
      source: 'phone',
      raised_by_name: 'Mr. Butt',
      raised_by_phone: null,
      student_id: 'st-hamza',
      category: 'fees',
      subject: 'Double charged',
      description: 'Charged twice for October.',
      priority: 'normal',
      assigned_to: null,
    });
    expect(c).toMatchObject({
      complaint_no: 'CMP-00005',
      status: 'open',
      student_name: 'Hamza Iqbal',
    });
    expect(
      d.triage(c.id, { category: 'fees', priority: 'high', assigned_to: 'em-farhan' })
        .assigned_name,
    ).toBe('Farhan Ali');
    expect(code(() => d.setStatus(c.id, 'resolved', ''))).toBe('validation_failed');
    d.setStatus(c.id, 'resolved', 'Refunded');
    expect(d.complaint(c.id)).toMatchObject({ status: 'resolved', resolution: 'Refunded' });
    d.setStatus(c.id, 'closed', '');
    expect(code(() => d.setStatus(c.id, 'in_progress', ''))).toBe('complaint_closed');
    expect(code(() => d.comment(c.id, 'x', false))).toBe('complaint_closed');
  });

  it('shows families only their own complaints, without internal notes; a reply reopens', () => {
    const d = new FrontOfficeDemoBackend();
    expect(d.myComplaints().map((c) => c.complaint_no)).toEqual(['CMP-00003']);
    const mine = d.myComplaint('k3');
    expect(mine.updates!.some((u) => u.internal)).toBe(false);
    expect(mine.assigned_name).toBeUndefined();
    expect(code(() => d.myComplaint('k1'))).toBe('not_found');
    const after = d.reply('k3', 'Still too much.');
    expect(after.status).toBe('in_progress');
    expect(after.updates!.at(-1)).toMatchObject({ by_family: true, to_status: 'in_progress' });
    const raised = d.raise({
      student_id: 'st-ali',
      category: 'safety',
      subject: 'Gate left open',
      description: 'At 2 pm.',
    });
    expect(raised.from_portal).toBe(true);
    expect(
      code(() =>
        d.raise({ student_id: 'st-sara', category: 'other', subject: 'x', description: 'y' }),
      ),
    ).toBe('not_found');
  });
});
