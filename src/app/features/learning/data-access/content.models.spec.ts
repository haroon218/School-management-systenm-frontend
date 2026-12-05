import { describe, expect, it } from 'vitest';
import {
  blankQuestion,
  classSubjects,
  cleanQuestion,
  countdown,
  describeResponse,
  isCorrect,
  questionProblem,
  type Question,
} from './content.models';
import type { Target } from './homework.models';

const t = (section: string, cls: string, subject: string): Target => ({
  section_id: section,
  section_name: 'A',
  class_id: cls,
  class_name: cls,
  branch_id: 'b',
  subject_id: subject,
  subject_name: subject,
});

describe('content models', () => {
  it('collapses section targets into class subjects', () => {
    const c = classSubjects([
      t('s1', 'G5', 'maths'),
      t('s2', 'G5', 'maths'),
      t('s2', 'G5', 'eng'),
      t('s3', 'G6', 'maths'),
    ]);
    expect(c.map((x) => x.id)).toEqual(['G5', 'G6']);
    expect(c[0].subjects.map((j) => j.id)).toEqual(['maths', 'eng']);
  });

  it('checks questions in the builder', () => {
    const mcq = blankQuestion('mcq');
    expect(questionProblem(mcq)).toBe('Write the question.');
    mcq.prompt = '2+2?';
    expect(questionProblem(mcq)).toContain('two options');
    mcq.options = ['3', '4'];
    mcq.answer = 1;
    expect(questionProblem(mcq)).toBeNull();
    const multi: Question = { ...blankQuestion('multi'), prompt: 'x', options: ['a', 'b', 'c'] };
    expect(questionProblem(multi)).toContain('at least one correct');
    const short: Question = { ...blankQuestion('short'), prompt: 'x', answer: [' '] };
    expect(questionProblem(short)).toContain('accepted answer');
    expect(questionProblem({ ...blankQuestion('true_false'), prompt: 'x', marks: 0 })).toContain(
      'Marks',
    );
  });

  it('cleans questions for the API', () => {
    expect(
      cleanQuestion({
        kind: 'short',
        prompt: ' x ',
        options: ['z'],
        answer: [' a ', '', 'b'],
        marks: 2,
      }),
    ).toEqual({
      kind: 'short',
      prompt: 'x',
      options: [],
      answer: ['a', 'b'],
      marks: 2,
    });
    expect(
      cleanQuestion({
        kind: 'multi',
        prompt: 'x',
        options: ['a', 'b'],
        answer: [1, 0, 1],
        marks: 1,
      }).answer,
    ).toEqual([0, 1]);
  });

  it('marks responses like the API', () => {
    const q = (kind: Question['kind'], answer: Question['answer']): Question => ({
      kind,
      prompt: 'x',
      options: ['a', 'b', 'c'],
      answer,
      marks: 1,
    });
    expect(isCorrect(q('mcq', 1), 1)).toBe(true);
    expect(isCorrect(q('mcq', 1), 0)).toBe(false);
    expect(isCorrect(q('multi', [0, 2]), [2, 0])).toBe(true);
    expect(isCorrect(q('multi', [0, 2]), [0])).toBe(false);
    expect(isCorrect(q('true_false', false), false)).toBe(true);
    expect(isCorrect(q('short', ['New York']), '  new   YORK ')).toBe(true);
    expect(isCorrect(q('short', ['New York']), '')).toBe(false);
    expect(isCorrect(q('mcq', 0), null)).toBe(false);
  });

  it('formats the countdown and responses', () => {
    expect(countdown(65_000)).toBe('1:05');
    expect(countdown(3_725_000)).toBe('1:02:05');
    expect(countdown(-5)).toBe('0:00');
    const q = { kind: 'multi' as const, options: ['a', 'b', 'c'] };
    expect(describeResponse(q, [0, 2])).toBe('a, c');
    expect(describeResponse({ kind: 'true_false', options: [] }, false)).toBe('False');
    expect(describeResponse({ kind: 'short', options: [] }, ['x', 'y'])).toBe('x / y');
    expect(describeResponse(q, null)).toBe('No answer');
  });
});
