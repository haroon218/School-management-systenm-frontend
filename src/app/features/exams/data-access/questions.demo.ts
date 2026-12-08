import { HttpErrorResponse } from '@angular/common/http';
import type { IdName } from './rules.models';
import {
  blueprintErrors,
  type ChapterCount,
  type Difficulty,
  type Generated,
  type GenerateInput,
  metaErrors,
  type QPaper,
  type QPaperInput,
  type QPaperSummary,
  pickQuestions,
  type Question,
  questionErrors,
  type QuestionFilter,
  type QuestionInput,
  type QuestionList,
  questionPayload,
  type QuestionType,
  sumMarks,
} from './questions.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

type Seed = [string, string, QuestionType, Difficulty, number, string, string[] | string];

/** Demo questions: [subject, chapter, type, difficulty, marks, body, options (first correct) | answer]. */
const SEED: Seed[] = [
  [
    'sub-mat',
    'Fractions',
    'mcq',
    'easy',
    1,
    'Which fraction is equal to 1/2?',
    ['2/4', '1/3', '3/4', '2/3'],
  ],
  ['sub-mat', 'Fractions', 'mcq', 'medium', 1, 'What is 3/4 + 1/8?', ['7/8', '4/12', '1', '5/8']],
  [
    'sub-mat',
    'Fractions',
    'mcq',
    'hard',
    2,
    'Which is the largest: 5/6, 7/9, 3/4 or 2/3?',
    ['5/6', '7/9', '3/4', '2/3'],
  ],
  ['sub-mat', 'Fractions', 'fill_blank', 'easy', 1, 'Half of 3/5 is ___.', '3/10'],
  [
    'sub-mat',
    'Fractions',
    'short',
    'medium',
    2,
    'Write 0.75 as a fraction in its simplest form.',
    '3/4',
  ],
  ['sub-mat', 'Fractions', 'true_false', 'easy', 1, 'The fraction 4/8 is equal to 1/2.', 'true'],
  [
    'sub-mat',
    'Geometry',
    'mcq',
    'easy',
    1,
    'How many sides does a hexagon have?',
    ['6', '5', '7', '8'],
  ],
  [
    'sub-mat',
    'Geometry',
    'mcq',
    'medium',
    1,
    'The angles of a triangle add up to:',
    ['180°', '90°', '270°', '360°'],
  ],
  ['sub-mat', 'Geometry', 'true_false', 'medium', 1, 'Every square is a rectangle.', 'true'],
  [
    'sub-mat',
    'Geometry',
    'short',
    'medium',
    2,
    'Find the perimeter of a rectangle 8 cm long and 5 cm wide.',
    '26 cm',
  ],
  [
    'sub-mat',
    'Geometry',
    'long',
    'hard',
    5,
    'A garden is 12 m long and 9 m wide. A path 1 m wide runs inside its edge. Find the area of the path. Show your working.',
    'Outer area 108 m²; inner 10 × 7 = 70 m²; path = 38 m².',
  ],
  ['sub-mat', 'Geometry', 'fill_blank', 'easy', 1, 'A right angle measures ___ degrees.', '90'],
  [
    'sub-mat',
    'Numbers',
    'mcq',
    'easy',
    1,
    'What is the place value of 7 in 4,732?',
    ['700', '7', '70', '7,000'],
  ],
  ['sub-mat', 'Numbers', 'short', 'easy', 2, 'Round 6,481 to the nearest hundred.', '6,500'],
  [
    'sub-mat',
    'Numbers',
    'long',
    'medium',
    5,
    'Ali buys 3 notebooks at Rs 45 each and 2 pens at Rs 30 each. He pays with a Rs 500 note. How much change does he get? Show your working.',
    '135 + 60 = 195; 500 − 195 = Rs 305.',
  ],
  [
    'sub-mat',
    'Numbers',
    'long',
    'hard',
    5,
    'Explain, with an example, why multiplying a number by 10 moves each digit one place to the left.',
    'Each place is worth ten times the place to its right…',
  ],
  [
    'sub-mat',
    'Numbers',
    'true_false',
    'medium',
    1,
    'Every even number is divisible by 4.',
    'false',
  ],
  [
    'sub-sci',
    'Plants',
    'mcq',
    'easy',
    1,
    'Which part of a plant makes food?',
    ['Leaf', 'Root', 'Stem', 'Flower'],
  ],
  [
    'sub-sci',
    'Plants',
    'short',
    'medium',
    2,
    'Name two things a plant needs for photosynthesis.',
    'Sunlight, water, carbon dioxide (any two).',
  ],
  [
    'sub-sci',
    'Plants',
    'fill_blank',
    'easy',
    1,
    'Plants take in water through their ___.',
    'roots',
  ],
  [
    'sub-sci',
    'Matter',
    'mcq',
    'medium',
    1,
    'Which of these is a gas at room temperature?',
    ['Oxygen', 'Iron', 'Water', 'Salt'],
  ],
  [
    'sub-sci',
    'Matter',
    'true_false',
    'easy',
    1,
    'Ice melting into water is a chemical change.',
    'false',
  ],
  [
    'sub-sci',
    'Matter',
    'long',
    'medium',
    5,
    'Describe the three states of matter and give one example of each.',
    'Solid (ice), liquid (water), gas (steam)…',
  ],
];

const LEVELS: Record<string, string> = {
  'sub-mat': 'lvl-junior',
  'sub-sci': 'lvl-junior',
};

/** In-memory question bank and papers for the demo workspace. */
export class QuestionsDemo {
  private questions: Question[];
  private papers: (Omit<QPaper, 'sections' | 'total_marks' | 'missing'> & {
    sections: QPaperInput['sections'];
    snapshot: Question[] | null;
  })[] = [];
  private n = 0;

  constructor(
    private readonly subjects: IdName[],
    private readonly levels: IdName[],
  ) {
    this.questions = SEED.map(([subject, chapter, type, difficulty, marks, body, extra], i) => ({
      id: `qb-${i + 1}`,
      subject_id: subject,
      subject_name: this.subjectName(subject),
      class_level_id: LEVELS[subject] ?? null,
      class_level_name: this.levelName(LEVELS[subject] ?? null),
      chapter,
      topic: '',
      type,
      difficulty,
      marks,
      body,
      options: Array.isArray(extra) ? extra.map((text, j) => ({ text, correct: j === 0 })) : [],
      answer: Array.isArray(extra) ? '' : extra,
      status: 'active',
      used_in: 0,
      updated_at: '2026-11-20T09:00:00Z',
    }));
    // Shuffle MCQ options so the correct one isn't always first.
    for (const q of this.questions) {
      if (q.options.length) {
        const k = q.id.length % q.options.length;
        q.options = [...q.options.slice(k), ...q.options.slice(0, k)];
      }
    }
    const pick = (ids: string[]) => ids.map((id) => `qb-${id}`);
    this.papers.push({
      id: 'qp-1',
      name: 'Class 5 Maths – unit test 1',
      subject_id: 'sub-mat',
      subject_name: 'Mathematics',
      class_level_id: 'lvl-junior',
      class_level_name: this.levelName('lvl-junior'),
      duration_minutes: 45,
      instructions: 'Answer all questions. Show your working for long answers.',
      sections: [
        {
          title: 'Section A – Objective',
          instructions: 'Choose the correct answer.',
          question_ids: pick(['1', '7', '13', '6']),
        },
        { title: 'Section B – Short answers', instructions: '', question_ids: pick(['5', '10']) },
        { title: 'Section C – Long answers', instructions: '', question_ids: pick(['15']) },
      ],
      blueprint: [],
      status: 'draft',
      snapshot: null,
      updated_at: '2026-11-28T10:00:00Z',
    });
  }

  private subjectName(id: string): string {
    return this.subjects.find((s) => s.id === id)?.name ?? 'Subject';
  }

  private levelName(id: string | null): string {
    return id ? (this.levels.find((l) => l.id === id)?.name ?? '') : '';
  }

  private usage(id: string): number {
    return this.papers.filter((p) => p.sections.some((s) => s.question_ids.includes(id))).length;
  }

  private withUsage(q: Question): Question {
    return { ...q, used_in: this.usage(q.id) };
  }

  private matchesLevel(q: Question, level?: string | null): boolean {
    return !level || !q.class_level_id || q.class_level_id === level;
  }

  list(f: QuestionFilter = {}): QuestionList {
    const status = f.status === 'all' ? '' : f.status || 'active';
    const q = (f.q ?? '').trim().toLowerCase();
    const items = this.questions
      .filter(
        (x) =>
          (!f.subject_id || x.subject_id === f.subject_id) &&
          this.matchesLevel(x, f.class_level_id) &&
          (!f.chapter || x.chapter.toLowerCase() === f.chapter.toLowerCase()) &&
          (!f.type || x.type === f.type) &&
          (!f.difficulty || x.difficulty === f.difficulty) &&
          (!status || x.status === status) &&
          (!q || x.body.toLowerCase().includes(q) || x.topic.toLowerCase().includes(q)),
      )
      .map((x) => this.withUsage(x))
      .sort(
        (a, b) =>
          a.subject_name.localeCompare(b.subject_name) ||
          a.chapter.localeCompare(b.chapter) ||
          a.topic.localeCompare(b.topic),
      );
    return { items: items.slice(0, 500), truncated: items.length > 500 };
  }

  chapters(subjectId: string, levelId: string | null): ChapterCount[] {
    const out: ChapterCount[] = [];
    for (const q of this.questions) {
      if (q.subject_id !== subjectId || q.status !== 'active' || !this.matchesLevel(q, levelId))
        continue;
      let c = out.find((x) => x.chapter.toLowerCase() === q.chapter.toLowerCase());
      if (!c) out.push((c = { chapter: q.chapter, count: 0, topics: [], by_difficulty: {} }));
      c.count++;
      c.by_difficulty[q.difficulty] = (c.by_difficulty[q.difficulty] ?? 0) + 1;
      if (q.topic && !c.topics.some((t) => t.toLowerCase() === q.topic.toLowerCase()))
        c.topics.push(q.topic);
    }
    return out.sort((a, b) => a.chapter.toLowerCase().localeCompare(b.chapter.toLowerCase()));
  }

  save(id: string | null, raw: QuestionInput): Question {
    const errs = Object.values(questionErrors(raw));
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    const input = questionPayload(raw);
    if (input.type === 'true_false') input.answer = input.answer.toLowerCase();
    const i = id ? this.questions.findIndex((q) => q.id === id) : -1;
    if (id && i < 0) throw fail(404, 'not_found', 'Question not found.');
    if (
      input.status === 'active' &&
      this.questions.some(
        (q) =>
          q.id !== id &&
          q.status === 'active' &&
          q.subject_id === input.subject_id &&
          q.body.trim().toLowerCase() === input.body.toLowerCase(),
      )
    )
      throw fail(422, 'validation', 'This subject already has this question.');
    const q: Question = {
      ...input,
      id: id ?? `qb-new-${++this.n}`,
      subject_name: this.subjectName(input.subject_id),
      class_level_name: this.levelName(input.class_level_id),
      used_in: 0,
      updated_at: new Date().toISOString(),
    };
    if (i >= 0) this.questions[i] = q;
    else this.questions.push(q);
    return this.withUsage(q);
  }

  remove(id: string): { outcome: 'deleted' | 'archived' } {
    const q = this.questions.find((x) => x.id === id);
    if (!q) throw fail(404, 'not_found', 'Question not found.');
    if (this.usage(id)) {
      q.status = 'archived';
      return { outcome: 'archived' };
    }
    this.questions = this.questions.filter((x) => x.id !== id);
    return { outcome: 'deleted' };
  }

  generate(input: GenerateInput): Generated {
    const errs = Object.values(blueprintErrors(input.sections));
    if (!input.subject_id) errs.unshift('Choose the subject.');
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    const seed = input.seed ?? Math.floor(Math.random() * 2 ** 31);
    const pool = this.list({
      subject_id: input.subject_id,
      class_level_id: input.class_level_id ?? undefined,
    }).items;
    const { sections, shortfalls } = pickQuestions(pool, input.sections, seed);
    return {
      seed,
      sections,
      shortfalls,
      total_marks: sumMarks(sections.flatMap((s) => s.questions)),
    };
  }

  listPapers(subjectId?: string): QPaperSummary[] {
    return this.papers
      .filter((p) => !subjectId || p.subject_id === subjectId)
      .map((p) => {
        const d = this.paper(p.id);
        return {
          id: p.id,
          name: p.name,
          subject_id: p.subject_id,
          subject_name: p.subject_name,
          class_level_id: p.class_level_id,
          class_level_name: p.class_level_name,
          duration_minutes: p.duration_minutes,
          total_marks: d.total_marks,
          questions: d.sections.reduce((n, s) => n + s.questions.length, 0),
          status: p.status,
          updated_at: p.updated_at,
        };
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  paper(id: string): QPaper {
    const p = this.papers.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Question paper not found.');
    const source = p.snapshot ?? this.questions;
    let missing = 0;
    const sections = p.sections.map((s) => {
      const questions = s.question_ids.flatMap((qid) => {
        const q = source.find((x) => x.id === qid);
        if (!q) missing++;
        return q ? [this.withUsage(q)] : [];
      });
      return {
        title: s.title,
        instructions: s.instructions,
        marks: sumMarks(questions),
        questions,
      };
    });
    const { snapshot: _s, sections: _x, ...rest } = p;
    return {
      ...rest,
      sections,
      total_marks: sumMarks(sections.flatMap((s) => s.questions)),
      missing,
    };
  }

  savePaper(id: string | null, input: QPaperInput): QPaper {
    const errs = Object.values(
      metaErrors({ ...input, class_level_id: input.class_level_id ?? null }),
    );
    const ids = input.sections.flatMap((s) => s.question_ids);
    if (!input.sections.length) errs.push('Use between 1 and 10 sections.');
    else if (!ids.length) errs.push('Add at least one question.');
    if (new Set(ids).size !== ids.length) errs.push('A question appears twice in the paper.');
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    const before = id ? this.papers.find((p) => p.id === id) : undefined;
    if (id && !before) throw fail(404, 'not_found', 'Question paper not found.');
    if (before?.status === 'final' && input.status === 'final')
      throw fail(409, 'paper_final', 'This paper is final. Move it back to draft to change it.');
    const qs = ids.map((qid) => this.questions.find((q) => q.id === qid));
    if (qs.some((q) => !q)) throw fail(422, 'validation', 'A question wasn’t found in the bank.');
    if (qs.some((q) => q!.subject_id !== input.subject_id))
      throw fail(422, 'validation', 'A question is from another subject.');
    const row = {
      id: id ?? `qp-new-${++this.n}`,
      name: input.name.trim(),
      subject_id: input.subject_id,
      subject_name: this.subjectName(input.subject_id),
      class_level_id: input.class_level_id,
      class_level_name: this.levelName(input.class_level_id),
      duration_minutes: input.duration_minutes,
      instructions: input.instructions.trim(),
      sections: input.sections,
      blueprint: input.blueprint,
      status: input.status,
      snapshot: input.status === 'final' ? qs.map((q) => ({ ...q! })) : null,
      updated_at: new Date().toISOString(),
    };
    if (before) this.papers[this.papers.indexOf(before)] = row;
    else this.papers.push(row);
    return this.paper(row.id);
  }

  deletePaper(id: string): void {
    if (!this.papers.some((p) => p.id === id))
      throw fail(404, 'not_found', 'Question paper not found.');
    this.papers = this.papers.filter((p) => p.id !== id);
  }
}
