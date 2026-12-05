import { describe, expect, it } from 'vitest';
import { BehaviourDemoBackend } from './behaviour.demo';
import { label, severityTone, signed, CATEGORIES } from './behaviour.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

describe('behaviour models', () => {
  it('formats points and labels', () => {
    expect(signed(3)).toBe('+3');
    expect(signed(-2)).toBe('−2');
    expect(signed(0)).toBe('0');
    expect(label(CATEGORIES, 'devices')).toBe('Phones and devices');
    expect(severityTone('major')).toBe('danger');
  });
});

describe('BehaviourDemoBackend', () => {
  it('reports, acts on and resolves an incident', () => {
    const d = new BehaviourDemoBackend();
    const i = d.report({
      student_id: 'stu-2',
      category: 'bullying',
      severity: 'major',
      location: null,
      description: 'Name-calling',
      witnesses: null,
    });
    expect(
      code(() =>
        d.addAction(i.id, {
          action: 'suspension',
          details: null,
          starts_on: '2026-01-02',
          ends_on: null,
        }),
      ),
    ).toBe('suspension_dates');
    expect(
      d.addAction(i.id, { action: 'warning', details: null, starts_on: null, ends_on: null })
        .action_count,
    ).toBe(1);
    expect(code(() => d.resolve(i.id, ' '))).toBe('validation_failed');
    expect(d.resolve(i.id, 'Apologised').status).toBe('resolved');
    expect(
      code(() =>
        d.addAction(i.id, { action: 'warning', details: null, starts_on: null, ends_on: null }),
      ),
    ).toBe('incident_resolved');
    expect(d.reopen(i.id).status).toBe('open');
  });

  it('tells the family once and then keeps the incident', () => {
    const d = new BehaviourDemoBackend();
    const id = d.list({ status: 'open', severity: '', q: 'pushed' })[0].id;
    d.notify(id);
    expect(code(() => d.notify(id))).toBe('already_notified');
    expect(code(() => d.remove(id))).toBe('incident_notified');
  });

  it('gives points to a group and totals them on the board', () => {
    const d = new BehaviourDemoBackend();
    expect(
      d.award({ student_ids: ['stu-1', 'stu-2', 'stu-1'], points: 2, reason: 'Teamwork' }).students,
    ).toBe(2);
    const board = d.board('cls-1');
    expect(board.find((r) => r.name === 'Ahmed Khan')).toMatchObject({
      merits: 4,
      demerits: 1,
      net: 3,
    });
    expect(code(() => d.award({ student_ids: ['stu-1'], points: 0, reason: 'x' }))).toBe(
      'validation_failed',
    );
  });

  it('shows the family only shared incidents, without witnesses', () => {
    const d = new BehaviourDemoBackend();
    const mine = d.myBehaviour('stu-1');
    expect(mine.incidents).toHaveLength(1);
    expect(mine.incidents[0].witnesses).toBeUndefined();
    expect(mine.points.every((p) => !p.can_remove && p.awarded_by_name === undefined)).toBe(true);
    expect(code(() => d.myBehaviour('stu-2'))).toBe('not_found');
  });
});
