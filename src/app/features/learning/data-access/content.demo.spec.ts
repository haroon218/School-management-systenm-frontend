import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ContentDemoBackend } from './content.demo';
import type { QuizInput } from './content.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};
const at = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

describe('ContentDemoBackend', () => {
  let d: ContentDemoBackend;
  beforeEach(() => (d = new ContentDemoBackend()));

  it('keeps a materials library and hides drafts from families', () => {
    const base = { class_id: 'cls-5', subject_id: 'sub-math', title: 'Video', published: true };
    expect(code(() => d.saveMaterial(null, { ...base, kind: 'link', url: 'javascript:x' }))).toBe(
      'validation_failed',
    );
    expect(code(() => d.saveMaterial(null, { ...base, kind: 'file' }))).toBe('validation_failed');
    const m = d.saveMaterial(null, { ...base, kind: 'link', url: 'https://example.com/v' });
    expect(d.materialList({ subject_id: 'sub-math' }).data[0].id).toBe(m.id);
    const family = d.myMaterials('st-ali').data.map((x) => x.title);
    expect(family).toContain('Video');
    expect(family).not.toContain('Plant cells (draft)');
    expect(code(() => d.myMaterials('st-sara'))).toBe('not_found');
    expect(
      code(() => d.saveMaterial(m.id, { ...base, subject_id: 'sub-eng', kind: 'note', body: 'x' })),
    ).toBe('validation_failed');
    d.removeMaterial(m.id);
    expect(code(() => d.materialGet(m.id))).toBe('not_found');
  });

  it('builds, publishes and locks quizzes', () => {
    const input: QuizInput = {
      section_id: 'sec-5a',
      subject_id: 'sub-math',
      title: 'Shapes',
      opens_at: at(-1),
      closes_at: at(5),
      max_attempts: 1,
      shuffle: false,
      questions: [],
      publish: true,
    };
    expect(code(() => d.saveQuiz(null, input))).toBe('no_questions');
    const z = d.saveQuiz(null, {
      ...input,
      publish: false,
      questions: [
        {
          kind: 'true_false',
          prompt: 'A square has 4 sides.',
          options: [],
          answer: true,
          marks: 2,
        },
      ],
    });
    expect(z).toMatchObject({ status: 'draft', total_marks: 2 });
    expect(d.publishQuiz(z.id).status).toBe('published');
    expect(code(() => d.publishQuiz(z.id))).toBe('already_published');
    const fractions = d.quizList({}).data.find((x) => x.title === 'Fractions check')!;
    expect(code(() => d.saveQuiz(fractions.id, { ...input, questions: [] }))).toBe('quiz_locked');
    expect(code(() => d.removeQuiz(fractions.id))).toBe('has_attempts');
    const sara = d.results(fractions.id).find((r) => r.full_name === 'Sara Khan')!;
    expect(sara).toMatchObject({ attempts: 1, best_score: 4 });
  });

  it('lets a family take a quiz, marks it, and reviews after it closes', () => {
    const list = d.myQuizzes('st-ali').data;
    const fractions = list.find((x) => x.title === 'Fractions check')!;
    expect(fractions.state).toBe('open');
    expect(list.find((x) => x.title === 'Spelling test')!.state).toBe('closed');
    const started = d.start(fractions.id, 'st-ali');
    const cur = started.current!;
    expect(cur.questions!.every((q) => q.answer === undefined)).toBe(true);
    expect(d.start(fractions.id, 'st-ali').current!.id).toBe(cur.id); // resume
    const [q1, q2, q3] = cur.questions!;
    const done = d.save(
      fractions.id,
      cur.id,
      'st-ali',
      { [q1.id]: 0, [q2.id]: false, [q3.id]: 'denominator' },
      true,
    );
    expect(done.attempts[0].score).toBe(3);
    expect(done.attempts[0].questions).toBeUndefined(); // still open: no marking shown
    expect(code(() => d.save(fractions.id, cur.id, 'st-ali', {}, true))).toBe('attempt_submitted');
    const spelling = d.myQuiz(list.find((x) => x.title === 'Spelling test')!.id, 'st-ali');
    expect(spelling.review).toBe(true);
    expect(spelling.attempts[0].questions!.map((q) => q.correct)).toEqual([false, true]);
    expect(code(() => d.start(spelling.id, 'st-ali'))).toBe('quiz_not_open');
  });
});
