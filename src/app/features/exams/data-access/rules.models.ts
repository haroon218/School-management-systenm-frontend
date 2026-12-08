/** Result rules (E1, D094): how a class level's results are decided. Levels without a set use the default. */

export type PassMode = 'paper' | 'percent';
export type PassSubjects = 'all' | 'selected';
export type MedicalPolicy = 'fail' | 'exempt';
export type RoundMarks = 'none' | 'nearest' | 'up';
export type RankMethod = 'competition' | 'dense';

export interface RuleSetInput {
  name: string;
  is_default: boolean;
  pass_mode: PassMode;
  /** Percent of each paper's maximum needed to pass (percent mode). */
  pass_percent: number;
  pass_subjects: PassSubjects;
  pass_subject_ids: string[];
  /** Overall percentage needed on top of subject passes; null = none. */
  aggregate_min_percent: number | null;
  /** Failed subjects that still give compartment; null = the school setting. */
  supplementary_max: number | null;
  grace_enabled: boolean;
  /** Grace per subject, as a percent of its maximum. */
  grace_max_percent: number;
  grace_max_subjects: number;
  medical_policy: MedicalPolicy;
  round_marks: RoundMarks;
  rank_method: RankMethod;
  rank_passed_only: boolean;
  class_level_ids: string[];
}

export interface RuleSet extends RuleSetInput {
  id: string;
  updated_at: string;
}

export interface IdName {
  id: string;
  name: string;
}

export const RULE_DEFAULTS: RuleSetInput = {
  name: '',
  is_default: false,
  pass_mode: 'paper',
  pass_percent: 33,
  pass_subjects: 'all',
  pass_subject_ids: [],
  aggregate_min_percent: null,
  supplementary_max: null,
  grace_enabled: false,
  grace_max_percent: 0,
  grace_max_subjects: 1,
  medical_policy: 'fail',
  round_marks: 'none',
  rank_method: 'competition',
  rank_passed_only: false,
  class_level_ids: [],
};

export const RULE_ERRORS: Record<string, string> = {
  default_rule_set: 'A school always has default rules. Make another set the default first.',
  too_many_rule_sets: 'A school can have up to 20 result rule sets.',
};

export function toRuleInput(s: RuleSet | null): RuleSetInput {
  if (!s) return { ...RULE_DEFAULTS, pass_subject_ids: [], class_level_ids: [] };
  const { id: _id, updated_at: _u, ...input } = s;
  return {
    ...input,
    pass_subject_ids: [...input.pass_subject_ids],
    class_level_ids: [...input.class_level_ids],
  };
}

/** The same checks the API makes, so the drawer can show them before saving. */
export function ruleErrors(r: RuleSetInput): Partial<Record<keyof RuleSetInput, string>> {
  const e: Partial<Record<keyof RuleSetInput, string>> = {};
  const name = r.name.trim();
  if (!name || name.length > 60) e.name = 'Enter a name of up to 60 characters.';
  if (!(r.pass_percent >= 0 && r.pass_percent <= 100))
    e.pass_percent = 'Enter a pass percentage from 0 to 100.';
  if (r.pass_subjects === 'selected' && !r.pass_subject_ids.length)
    e.pass_subject_ids = 'Pick the subjects a student must pass.';
  if (
    r.aggregate_min_percent != null &&
    !(r.aggregate_min_percent >= 0 && r.aggregate_min_percent <= 100)
  )
    e.aggregate_min_percent = 'Enter an overall minimum from 0 to 100.';
  if (
    r.supplementary_max != null &&
    !(
      Number.isInteger(r.supplementary_max) &&
      r.supplementary_max >= 0 &&
      r.supplementary_max <= 10
    )
  )
    e.supplementary_max = 'Allow 0 to 10 subjects.';
  if (r.grace_enabled && !(r.grace_max_percent > 0))
    e.grace_max_percent = 'Enter how much grace a subject can get.';
  else if (!(r.grace_max_percent >= 0 && r.grace_max_percent <= 20))
    e.grace_max_percent = "Grace can be up to 20% of a subject's marks.";
  if (!(
    Number.isInteger(r.grace_max_subjects) &&
    r.grace_max_subjects >= 1 &&
    r.grace_max_subjects <= 10
  ))
    e.grace_max_subjects = 'Grace can go to 1 to 10 subjects.';
  return e;
}

/** The rules in plain words, one line each, for the setup page. */
export function ruleSummary(r: RuleSetInput, subjects: IdName[]): string[] {
  const out: string[] = [];
  out.push(
    r.pass_mode === 'percent'
      ? `Pass a subject with ${r.pass_percent}% of its marks.`
      : "Pass a subject at its paper's pass mark.",
  );
  if (r.pass_subjects === 'selected') {
    const names = r.pass_subject_ids.map(
      (id) => subjects.find((s) => s.id === id)?.name ?? 'a subject',
    );
    out.push(`Only ${listOf(names)} ${names.length === 1 ? 'decides' : 'decide'} pass or fail.`);
  }
  if (r.aggregate_min_percent != null)
    out.push(`Needs ${r.aggregate_min_percent}% overall to pass.`);
  out.push(
    r.supplementary_max == null
      ? 'Compartment limit follows the exam settings.'
      : r.supplementary_max === 0
        ? 'No compartment: any failed subject fails the result.'
        : `Compartment for up to ${r.supplementary_max} failed ${plural(r.supplementary_max, 'subject')}.`,
  );
  if (r.grace_enabled)
    out.push(
      `Grace up to ${r.grace_max_percent}% of a subject's marks, in up to ${r.grace_max_subjects} ${plural(r.grace_max_subjects, 'subject')}.`,
    );
  if (r.medical_policy === 'exempt') out.push('A medical absence is left out instead of failing.');
  if (r.round_marks !== 'none')
    out.push(
      r.round_marks === 'up'
        ? 'Marks round up to whole numbers.'
        : 'Marks round to the nearest whole number.',
    );
  out.push(
    (r.rank_method === 'dense'
      ? 'Ties share a rank; the next rank follows on (1, 1, 2).'
      : 'Ties share a rank; the next is skipped (1, 1, 3).') +
      (r.rank_passed_only ? ' Only passed students are ranked.' : ''),
  );
  return out;
}

function plural(n: number, word: string): string {
  return n === 1 ? word : `${word}s`;
}

function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
