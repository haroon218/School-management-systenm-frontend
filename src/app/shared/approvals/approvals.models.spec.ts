import { describe, expect, it } from 'vitest';
import {
  conditionText,
  isHalfDay,
  stepText,
  waitedText,
  workflowErrors,
  type WorkflowInput,
} from './approvals.models';

const base = (over: Partial<WorkflowInput> = {}): WorkflowInput => ({
  request_type: 'bill',
  name: 'Big bills',
  conditions: {},
  steps: [{ approver: 'manager' }],
  ...over,
});

describe('approvals models', () => {
  it('accepts a valid workflow', () => {
    expect(workflowErrors(base())).toEqual({});
  });

  it('flags missing name, steps, approvers and bad ranges', () => {
    expect(workflowErrors(base({ name: ' ' }))['name']).toBeTruthy();
    expect(workflowErrors(base({ steps: [] }))['steps']).toBeTruthy();
    const six = Array.from({ length: 6 }, () => ({ approver: 'manager' as const }));
    expect(workflowErrors(base({ steps: six }))['steps']).toBeTruthy();
    expect(workflowErrors(base({ steps: [{ approver: 'role' }] }))['steps.0']).toBe(
      'Pick the role.',
    );
    expect(workflowErrors(base({ steps: [{ approver: 'person' }] }))['steps.0']).toBe(
      'Pick the person.',
    );
    expect(
      workflowErrors(base({ conditions: { min_amount_minor: 500, max_amount_minor: 100 } }))[
        'amount'
      ],
    ).toContain('upper');
    expect(workflowErrors(base({ conditions: { min_amount_minor: -1 } }))['amount']).toBeTruthy();
    expect(workflowErrors(base({ conditions: { min_days: 1.3 } }))['days']).toBeTruthy();
    expect(workflowErrors(base({ escalate_after_days: 0 }))['escalate_after_days']).toBeTruthy();
    expect(workflowErrors(base({ escalate_after_days: 3 }))['escalate_after_days']).toBeUndefined();
  });

  it('knows half days', () => {
    expect(isHalfDay(1.5)).toBe(true);
    expect(isHalfDay(2)).toBe(true);
    expect(isHalfDay(1.25)).toBe(false);
    expect(isHalfDay(367)).toBe(false);
  });

  it('describes conditions in words', () => {
    const money = (m: number) => `Rs ${m / 100}`;
    expect(conditionText({ request_type: 'bill', conditions: {} }, money)).toBe('Every request');
    expect(
      conditionText({ request_type: 'bill', conditions: { min_amount_minor: 5000 } }, money),
    ).toBe('Rs 50 or more');
    expect(
      conditionText({ request_type: 'leave', conditions: { min_days: 1, max_days: 3 } }, money),
    ).toBe('1 day to 3 days');
    expect(
      conditionText({ request_type: 'leave', conditions: { branch_ids: ['b1'] } }, money, {
        branches: { b1: 'Main' },
      }),
    ).toBe('Main');
    expect(
      conditionText({ request_type: 'leave', conditions: { department_ids: ['a', 'b'] } }, money),
    ).toBe('2 departments');
  });

  it('formats waiting time and steps', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    expect(waitedText('2026-12-08T09:00:00Z', now)).toBe('Since today');
    expect(waitedText('2026-12-07T09:00:00Z', now)).toBe('Waiting 1 day');
    expect(waitedText('2026-12-04T09:00:00Z', now)).toBe('Waiting 4 days');
    expect(stepText({ current_step: 1, step_count: 3 })).toBe('Step 2 of 3');
  });
});
