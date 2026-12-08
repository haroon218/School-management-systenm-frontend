import { describe, expect, it } from 'vitest';
import { ExamsDemoBackend } from './exams.demo';
import {
  addQuestions,
  answerLine,
  blueprintErrors,
  durationLabel,
  EMPTY_QUESTION,
  firstNumber,
  metaErrors,
  moveQuestion,
  paperPayload,
  paperTotal,
  pickQuestions,
  type Question,
  questionErrors,
  type QuestionInput,
  questionPayload,
  removeQuestion,
  ruleLabel,
  swapCandidates,
} from './questions.models';

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as { error?: { code?: string } }).error?.code ?? 'thrown';
  }
  return 'none';
};

const input = (x: Partial<QuestionInput>): QuestionInput => ({
  ...EMPTY_QUESTION,
  subject_id: 'sub-mat',
  body: 'What is 2 + 2?',
  options: [
    { text: '3', correct: false },
    { text: '4', correct: true },
  ],
  ...x,
});

let n = 0;
const q = (x: Partial<Question>): Question => ({
  id: `q${++n}`,
  subject_id: 's',
  subject_name: 'Maths',
  class_level_id: null,
  class_level_name: '',
  chapter: 'Algebra',
  topic: '',
  type: 'mcq',
  difficulty: 'easy',
  marks: 1,
  body: 'Q',
  options: [],
  answer: '',
  status: 'active',
  used_in: 0,
  updated_at: '',
  ...x,
});

describe('questionErrors', () => {
  it('accepts a valid MCQ and drops blank options from the payload', () => {
    const i = input({ options: [...input({}).options, { text: '  ', correct: false }] });
    expect(questionErrors(i)).toEqual({});
    expect(questionPayload(i).options).toHaveLength(2);
    expect(questionPayload(input({ type: 'short' })).options).toEqual([]);
  });

  it('mirrors the API rules', () => {
    expect(questionErrors(input({ subject_id: '' })).subject_id).toBeTruthy();
    expect(questionErrors(input({ marks: 0.25 })).marks).toBeTruthy();
    expect(questionErrors(input({ marks: 101 })).marks).toBeTruthy();
    expect(questionErrors(input({ body: ' ' })).body).toBeTruthy();
    expect(questionErrors(input({ options: [{ text: 'a', correct: true }] })).options).toMatch(
      /2 and 6/,
    );
    expect(
      questionErrors(
        input({
          options: [
            { text: 'a', correct: false },
            { text: 'b', correct: false },
          ],
        }),
      ).options,
    ).toMatch(/correct/);
    expect(
      questionErrors(
        input({
          options: [
            { text: 'a', correct: true },
            { text: 'A', correct: false },
          ],
        }),
      ).options,
    ).toMatch(/same/);
    expect(questionErrors(input({ type: 'true_false', answer: '' })).answer).toBeTruthy();
    expect(questionErrors(input({ type: 'true_false', answer: 'false' }))).toEqual({});
    expect(questionErrors(input({ type: 'fill_blank', answer: 'x' })).body).toMatch(/___/);
    expect(
      questionErrors(input({ type: 'fill_blank', body: 'Water boils at ___' })).answer,
    ).toBeTruthy();
  });
});

describe('pickQuestions', () => {
  const pool = [
    q({ type: 'mcq', difficulty: 'easy' }),
    q({ type: 'mcq', difficulty: 'easy', used_in: 3 }),
    q({ type: 'mcq', difficulty: 'hard', chapter: 'Algebra' }),
    q({ type: 'mcq', difficulty: 'easy', chapter: 'Geometry', used_in: 1 }),
    q({ type: 'long', difficulty: 'hard', marks: 5 }),
  ];

  it('fills narrow rules first, never repeats and reports shortfalls', () => {
    const { sections, shortfalls } = pickQuestions(
      pool,
      [
        {
          title: 'A',
          instructions: '',
          rules: [{ type: 'mcq', difficulty: '', chapter: '', count: 3 }],
        },
        {
          title: 'B',
          instructions: '',
          rules: [
            { type: 'mcq', difficulty: 'hard', chapter: 'algebra', count: 1 },
            { type: 'long', difficulty: '', chapter: '', count: 2 },
          ],
        },
      ],
      42,
    );
    expect(sections[1]!.questions[0]!.difficulty).toBe('hard');
    expect(sections[0]!.questions.every((x) => x.difficulty === 'easy')).toBe(true);
    const ids = sections.flatMap((s) => s.questions.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(shortfalls).toEqual([
      { section: 1, rule: 1, label: '2 × long answer', wanted: 2, found: 1 },
    ]);
    expect(sections[1]!.marks).toBe(6);
  });

  it('prefers questions used in fewer papers and repeats for a seed', () => {
    const bp = [
      {
        title: 'A',
        instructions: '',
        rules: [{ type: 'mcq' as const, difficulty: 'easy' as const, chapter: '', count: 2 }],
      },
    ];
    const a = pickQuestions(pool, bp, 7).sections[0]!.questions;
    expect(a.some((x) => x.used_in === 3)).toBe(false);
    expect(pickQuestions(pool, bp, 7).sections[0]!.questions.map((x) => x.id)).toEqual(
      a.map((x) => x.id),
    );
  });
});

describe('paper helpers', () => {
  const a = q({ marks: 2 });
  const b = q({ marks: 3 });
  const c = q({ marks: 5, type: 'long' });
  const secs = [
    { title: 'A', instructions: '', marks: 5, questions: [a, b] },
    { title: 'B', instructions: '', marks: 5, questions: [c] },
  ];

  it('moves, removes and adds questions with marks kept in step', () => {
    expect(moveQuestion(secs, 0, 0, 1)[0]!.questions.map((x) => x.id)).toEqual([b.id, a.id]);
    expect(moveQuestion(secs, 0, 0, -1)).toBe(secs);
    const r = removeQuestion(secs, 0, 1);
    expect(r[0]!.marks).toBe(2);
    expect(paperTotal(r)).toBe(7);
    const d = q({ marks: 1 });
    const added = addQuestions(secs, 1, [d, a]);
    expect(added[1]!.questions.map((x) => x.id)).toEqual([c.id, d.id]);
    expect(firstNumber(secs, 1)).toBe(3);
  });

  it('swaps for an unused question of the same type and difficulty, same chapter first', () => {
    const other = q({ chapter: 'Geometry' });
    const same = q({ chapter: 'Algebra', used_in: 2 });
    expect(
      swapCandidates(secs, a, [a, b, other, same, q({ difficulty: 'hard' })]).map((x) => x.id),
    ).toEqual([same.id, other.id]);
  });

  it('builds the payload and labels', () => {
    const body = paperPayload(
      {
        name: ' T1 ',
        subject_id: 's',
        class_level_id: '',
        duration_minutes: 45,
        instructions: ' x ',
      },
      secs,
      [],
      'final',
    );
    expect(body).toMatchObject({
      name: 'T1',
      class_level_id: null,
      instructions: 'x',
      status: 'final',
    });
    expect(body.sections[0]!.question_ids).toEqual([a.id, b.id]);
    expect(
      metaErrors({
        name: '',
        subject_id: '',
        class_level_id: null,
        duration_minutes: 700,
        instructions: '',
      }),
    ).toMatchObject({
      name: expect.any(String),
      subject_id: expect.any(String),
      duration_minutes: expect.any(String),
    });
    expect(blueprintErrors([])['sections']).toBeTruthy();
    expect(
      blueprintErrors([
        {
          title: '',
          instructions: '',
          rules: [{ type: '', difficulty: '', chapter: '', count: 0 }],
        },
      ]),
    ).toMatchObject({ 's0.title': expect.any(String), 's0.r0.count': '1–100' });
    expect(ruleLabel({ type: 'mcq', difficulty: 'hard', chapter: 'Algebra', count: 2 })).toBe(
      '2 × hard multiple choice from Algebra',
    );
    expect(durationLabel(90)).toBe('1 h 30 min');
    expect(durationLabel(45)).toBe('45 min');
    expect(
      answerLine(
        q({
          options: [
            { text: '3', correct: false },
            { text: '4', correct: true },
          ],
        }),
      ),
    ).toBe('(b) 4');
    expect(answerLine(q({ type: 'true_false', answer: 'false' }))).toBe('False');
    expect(answerLine(q({ type: 'short', answer: '' }))).toBe('—');
  });
});

describe('questions demo', () => {
  it('lists, filters, counts chapters and refuses duplicates', () => {
    const d = new ExamsDemoBackend().qb;
    const all = d.list({ subject_id: 'sub-mat' }).items;
    expect(all.length).toBeGreaterThan(10);
    expect(d.list({ subject_id: 'sub-mat', chapter: 'fractions', type: 'mcq' }).items).toHaveLength(
      3,
    );
    const ch = d.chapters('sub-mat', null);
    expect(ch.map((c) => c.chapter)).toEqual(['Fractions', 'Geometry', 'Numbers']);
    expect(code(() => d.save(null, input({ body: all[0]!.body })))).toBe('validation');
    const added = d.save(null, input({ body: 'New one?' }));
    expect(added.subject_name).toBe('Mathematics');
  });

  it('archives used questions, keeps final papers as they were and locks them', () => {
    const d = new ExamsDemoBackend().qb;
    const paper = d.paper('qp-1');
    const used = paper.sections[0]!.questions[0]!;
    expect(used.used_in).toBe(1);
    expect(d.remove(used.id)).toEqual({ outcome: 'archived' });
    const unused = d.list({ subject_id: 'sub-mat' }).items.find((x) => !x.used_in)!;
    expect(d.remove(unused.id)).toEqual({ outcome: 'deleted' });

    const body = paperPayload(
      { ...paper, class_level_id: paper.class_level_id },
      paper.sections,
      [],
      'final',
    );
    d.savePaper('qp-1', body);
    const q2 = paper.sections[1]!.questions[0]!;
    d.save(q2.id, { ...input({}), ...q2, body: 'Changed' });
    expect(d.paper('qp-1').sections[1]!.questions[0]!.body).not.toBe('Changed');
    expect(code(() => d.savePaper('qp-1', body))).toBe('paper_final');
    d.savePaper('qp-1', { ...body, status: 'draft' });
    expect(d.paper('qp-1').sections[1]!.questions[0]!.body).toBe('Changed');
  });

  it('generates from the blueprint and checks the paper subject', () => {
    const d = new ExamsDemoBackend().qb;
    const g = d.generate({
      subject_id: 'sub-mat',
      class_level_id: null,
      seed: 3,
      sections: [
        {
          title: 'A',
          instructions: '',
          rules: [{ type: 'long', difficulty: '', chapter: '', count: 5 }],
        },
      ],
    });
    expect(g.sections[0]!.questions).toHaveLength(3);
    expect(g.shortfalls[0]).toMatchObject({ wanted: 5, found: 3 });
    const sci = d.list({ subject_id: 'sub-sci' }).items[0]!;
    expect(
      code(() =>
        d.savePaper(null, {
          name: 'X',
          subject_id: 'sub-mat',
          class_level_id: null,
          duration_minutes: 0,
          instructions: '',
          sections: [{ title: 'A', instructions: '', question_ids: [sci.id] }],
          blueprint: [],
          status: 'draft',
        }),
      ),
    ).toBe('validation');
    expect(d.listPapers()).toHaveLength(1);
  });
});
