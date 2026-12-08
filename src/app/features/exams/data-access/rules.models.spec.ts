import { describe, expect, it } from 'vitest';
import { ExamsDemoBackend } from './exams.demo';
import { sameEntry } from './exams.models';
import { ruleErrors, ruleSummary, type RuleSetInput, toRuleInput } from './rules.models';

const subjects = [
  { id: 's1', name: 'English' },
  { id: 's2', name: 'Mathematics' },
  { id: 's3', name: 'Urdu' },
];
const rules = (x: Partial<RuleSetInput> = {}): RuleSetInput => ({
  ...toRuleInput(null),
  name: 'Board',
  ...x,
});

describe('ruleErrors', () => {
  it('accepts the defaults with a name', () => {
    expect(ruleErrors(rules())).toEqual({});
  });

  it('reports every problem at once', () => {
    const e = ruleErrors(
      rules({
        name: ' ',
        pass_percent: 120,
        pass_subjects: 'selected',
        aggregate_min_percent: -1,
        supplementary_max: 11,
        grace_enabled: true,
        grace_max_percent: 0,
        grace_max_subjects: 0,
      }),
    );
    expect(Object.keys(e).sort()).toEqual([
      'aggregate_min_percent',
      'grace_max_percent',
      'grace_max_subjects',
      'name',
      'pass_percent',
      'pass_subject_ids',
      'supplementary_max',
    ]);
  });

  it('caps grace at 20% of a subject', () => {
    expect(
      ruleErrors(rules({ grace_enabled: true, grace_max_percent: 25 })).grace_max_percent,
    ).toContain('20%');
  });
});

describe('ruleSummary', () => {
  it('describes the standard rules', () => {
    expect(ruleSummary(rules(), subjects)).toEqual([
      "Pass a subject at its paper's pass mark.",
      'Compartment limit follows the exam settings.',
      'Ties share a rank; the next is skipped (1, 1, 3).',
    ]);
  });

  it('describes every option in plain words', () => {
    const lines = ruleSummary(
      rules({
        pass_mode: 'percent',
        pass_percent: 40,
        pass_subjects: 'selected',
        pass_subject_ids: ['s1', 's2', 's3'],
        aggregate_min_percent: 45,
        supplementary_max: 2,
        grace_enabled: true,
        grace_max_percent: 3,
        grace_max_subjects: 1,
        medical_policy: 'exempt',
        round_marks: 'up',
        rank_method: 'dense',
        rank_passed_only: true,
      }),
      subjects,
    );
    expect(lines).toEqual([
      'Pass a subject with 40% of its marks.',
      'Only English, Mathematics and Urdu decide pass or fail.',
      'Needs 45% overall to pass.',
      'Compartment for up to 2 failed subjects.',
      "Grace up to 3% of a subject's marks, in up to 1 subject.",
      'A medical absence is left out instead of failing.',
      'Marks round up to whole numbers.',
      'Ties share a rank; the next rank follows on (1, 1, 2). Only passed students are ranked.',
    ]);
  });

  it('says when no compartment is allowed', () => {
    expect(ruleSummary(rules({ supplementary_max: 0 }), subjects)).toContain(
      'No compartment: any failed subject fails the result.',
    );
  });
});

describe('demo rule sets', () => {
  it('moves class levels and the default between sets', () => {
    const d = new ExamsDemoBackend();
    const made = d.saveRuleSet(
      null,
      rules({ name: 'Seniors', is_default: true, class_level_ids: ['lvl-junior'] }),
    );
    const all = d.listRuleSets();
    expect(all.filter((s) => s.is_default).map((s) => s.id)).toEqual([made.id]);
    expect(all.find((s) => s.id === 'rr-junior')!.class_level_ids).toEqual([]);
    expect(() => d.deleteRuleSet(made.id)).toThrow();
    expect(() => d.saveRuleSet(made.id, { ...toRuleInput(made), is_default: false })).toThrow();
    d.deleteRuleSet('rr-std');
    expect(d.listRuleSets().map((s) => s.name)).toEqual(['Junior school', 'Seniors']);
  });

  it('rejects a duplicate name', () => {
    const d = new ExamsDemoBackend();
    expect(() => d.saveRuleSet(null, rules({ name: 'standard' }))).toThrow();
  });
});

describe('absence reason', () => {
  it('makes a mark entry dirty', () => {
    const base = { enrollment_id: 'e', is_absent: true, is_exempt: false };
    expect(
      sameEntry({ ...base, absence_reason: 'absent' }, { ...base, absence_reason: 'medical' }),
    ).toBe(false);
    expect(
      sameEntry({ ...base, absence_reason: 'leave' }, { ...base, absence_reason: 'leave' }),
    ).toBe(true);
  });
});
