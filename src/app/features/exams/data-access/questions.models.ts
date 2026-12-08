/** Question bank and paper generator (E8, D101). */

export type QuestionType = 'mcq' | 'true_false' | 'short' | 'long' | 'fill_blank';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'active' | 'archived';
export type QPaperStatus = 'draft' | 'final';

export const QUESTION_TYPES: QuestionType[] = ['mcq', 'true_false', 'short', 'long', 'fill_blank'];
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export const QTYPE: Record<QuestionType, string> = {
  mcq: 'Multiple choice',
  true_false: 'True / false',
  short: 'Short answer',
  long: 'Long answer',
  fill_blank: 'Fill in the blank',
};
export const DIFFICULTY: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};
export const DIFFICULTY_TONE: Record<Difficulty, 'success' | 'warning' | 'danger'> = {
  easy: 'success',
  medium: 'warning',
  hard: 'danger',
};

export interface QOption {
  text: string;
  correct: boolean;
}

export interface Question {
  id: string;
  subject_id: string;
  subject_name: string;
  class_level_id: string | null;
  class_level_name: string;
  chapter: string;
  topic: string;
  type: QuestionType;
  difficulty: Difficulty;
  marks: number;
  body: string;
  options: QOption[];
  answer: string;
  status: QuestionStatus;
  used_in: number;
  updated_at: string;
}

export interface QuestionInput {
  subject_id: string;
  class_level_id: string | null;
  chapter: string;
  topic: string;
  type: QuestionType;
  difficulty: Difficulty;
  marks: number;
  body: string;
  options: QOption[];
  answer: string;
  status: QuestionStatus;
}

export interface QuestionFilter {
  subject_id?: string;
  class_level_id?: string;
  chapter?: string;
  type?: QuestionType | '';
  difficulty?: Difficulty | '';
  status?: QuestionStatus | 'all' | '';
  q?: string;
}

export interface QuestionList {
  items: Question[];
  truncated: boolean;
}

export interface ChapterCount {
  chapter: string;
  count: number;
  topics: string[];
  by_difficulty: Partial<Record<Difficulty, number>>;
}

export interface PaperRule {
  type: QuestionType | '';
  difficulty: Difficulty | '';
  chapter: string;
  count: number;
}

export interface BlueprintSection {
  title: string;
  instructions: string;
  rules: PaperRule[];
}

export interface GenerateInput {
  subject_id: string;
  class_level_id: string | null;
  seed: number | null;
  sections: BlueprintSection[];
}

export interface Shortfall {
  section: number;
  rule: number;
  label: string;
  wanted: number;
  found: number;
}

export interface PaperSectionFull {
  title: string;
  instructions: string;
  marks: number;
  questions: Question[];
}

export interface Generated {
  seed: number;
  sections: PaperSectionFull[];
  total_marks: number;
  shortfalls: Shortfall[];
}

export interface QPaperInput {
  name: string;
  subject_id: string;
  class_level_id: string | null;
  duration_minutes: number;
  instructions: string;
  sections: { title: string; instructions: string; question_ids: string[] }[];
  blueprint: BlueprintSection[];
  status: QPaperStatus;
}

export interface QPaperSummary {
  id: string;
  name: string;
  subject_id: string;
  subject_name: string;
  class_level_id: string | null;
  class_level_name: string;
  duration_minutes: number;
  total_marks: number;
  questions: number;
  status: QPaperStatus;
  updated_at: string;
}

export interface QPaper {
  id: string;
  name: string;
  subject_id: string;
  subject_name: string;
  class_level_id: string | null;
  class_level_name: string;
  duration_minutes: number;
  instructions: string;
  sections: PaperSectionFull[];
  blueprint: BlueprintSection[];
  total_marks: number;
  status: QPaperStatus;
  missing: number;
  updated_at: string;
}

/** Messages for the API's conflict codes. */
export const QUESTION_ERRORS: Record<string, string> = {
  too_many_questions: 'The question bank holds up to 20,000 questions.',
  too_many_papers: 'A school can keep up to 2,000 question papers.',
  paper_final: 'This paper is final. Move it back to draft to change it.',
  pdf_unavailable: 'PDF downloads aren’t set up on this server — use Print instead.',
};

export const EMPTY_QUESTION: QuestionInput = {
  subject_id: '',
  class_level_id: null,
  chapter: '',
  topic: '',
  type: 'mcq',
  difficulty: 'medium',
  marks: 1,
  body: '',
  options: [
    { text: '', correct: false },
    { text: '', correct: false },
    { text: '', correct: false },
    { text: '', correct: false },
  ],
  answer: '',
  status: 'active',
};

export function toQuestionInput(q: Question): QuestionInput {
  return {
    subject_id: q.subject_id,
    class_level_id: q.class_level_id,
    chapter: q.chapter,
    topic: q.topic,
    type: q.type,
    difficulty: q.difficulty,
    marks: q.marks,
    body: q.body,
    options: q.options.map((o) => ({ ...o })),
    answer: q.answer,
    status: q.status,
  };
}

/** Client-side checks, the same as the API's. */
export function questionErrors(q: QuestionInput): Partial<Record<keyof QuestionInput, string>> {
  const e: Partial<Record<keyof QuestionInput, string>> = {};
  if (!q.subject_id) e.subject_id = 'Choose the subject.';
  if (q.chapter.trim().length > 80) e.chapter = 'Keep the chapter under 80 characters.';
  if (q.topic.trim().length > 80) e.topic = 'Keep the topic under 80 characters.';
  if (!(q.marks >= 0.5 && q.marks <= 100)) e.marks = 'Marks must be between 0.5 and 100.';
  const body = q.body.trim();
  if (!body || body.length > 4000) e.body = 'Write the question in up to 4,000 characters.';
  const answer = q.answer.trim();
  if (answer.length > 4000) e.answer = 'Keep the answer under 4,000 characters.';
  if (q.type === 'mcq') {
    const opts = q.options.filter((o) => o.text.trim());
    const texts = opts.map((o) => o.text.trim().toLowerCase());
    if (opts.some((o) => o.text.trim().length > 500))
      e.options = 'Keep each option under 500 characters.';
    else if (new Set(texts).size !== texts.length) e.options = 'Two options say the same thing.';
    else if (opts.length < 2 || opts.length > 6) e.options = 'Give between 2 and 6 options.';
    else if (!opts.some((o) => o.correct)) e.options = 'Mark the correct option.';
  } else if (q.type === 'true_false') {
    if (answer !== 'true' && answer !== 'false')
      e.answer = 'Choose whether the statement is true or false.';
  } else if (q.type === 'fill_blank') {
    if (body && !body.includes('__')) e.body = 'Mark the blank with ___ in the question.';
    if (!answer) e.answer = 'Write the word or words that fill the blank.';
  }
  return e;
}

/** The body sent to the API: trimmed, options only for MCQs. */
export function questionPayload(q: QuestionInput): QuestionInput {
  return {
    ...q,
    chapter: q.chapter.trim(),
    topic: q.topic.trim(),
    body: q.body.trim(),
    answer: q.answer.trim(),
    options:
      q.type === 'mcq'
        ? q.options.filter((o) => o.text.trim()).map((o) => ({ ...o, text: o.text.trim() }))
        : [],
  };
}

/** "2 × hard multiple choice from Algebra". */
export function ruleLabel(r: PaperRule): string {
  const parts: string[] = [];
  if (r.difficulty) parts.push(DIFFICULTY[r.difficulty].toLowerCase());
  parts.push(r.type ? QTYPE[r.type].toLowerCase() : 'any type');
  if (r.chapter) parts.push(`from ${r.chapter}`);
  return `${r.count} × ${parts.join(' ')}`;
}

export function blueprintCount(secs: BlueprintSection[]): number {
  return secs.reduce((n, s) => n + s.rules.reduce((m, r) => m + (r.count || 0), 0), 0);
}

/** Errors keyed "sections", "s0.title", "s0.r1.count". */
export function blueprintErrors(secs: BlueprintSection[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (!secs.length || secs.length > 10) e['sections'] = 'Use between 1 and 10 sections.';
  secs.forEach((s, i) => {
    const t = s.title.trim();
    if (!t || t.length > 80) e[`s${i}.title`] = 'Give the section a title.';
    if (s.instructions.trim().length > 300)
      e[`s${i}.instructions`] = 'Keep section instructions under 300 characters.';
    if (!s.rules.length || s.rules.length > 10) e[`s${i}.rules`] = 'Add between 1 and 10 rules.';
    s.rules.forEach((r, j) => {
      if (!(Number.isInteger(r.count) && r.count >= 1 && r.count <= 100))
        e[`s${i}.r${j}.count`] = '1–100';
    });
  });
  if (blueprintCount(secs) > 200) e['sections'] = 'A paper holds up to 200 questions.';
  return e;
}

export function emptyRule(): PaperRule {
  return { type: '', difficulty: '', chapter: '', count: 5 };
}

/** A sensible starting blueprint: objective, short and long sections. */
export function starterBlueprint(): BlueprintSection[] {
  return [
    {
      title: 'Section A – Objective',
      instructions: 'Choose the correct answer.',
      rules: [{ type: 'mcq', difficulty: '', chapter: '', count: 10 }],
    },
    {
      title: 'Section B – Short answers',
      instructions: 'Answer briefly.',
      rules: [{ type: 'short', difficulty: '', chapter: '', count: 5 }],
    },
    {
      title: 'Section C – Long answers',
      instructions: 'Answer in detail.',
      rules: [{ type: 'long', difficulty: '', chapter: '', count: 2 }],
    },
  ];
}

/** How many active questions a rule could draw from (before other rules take theirs). */
export function ruleSupply(r: PaperRule, pool: Question[]): number {
  return pool.filter((q) => ruleMatches(r, q)).length;
}

export function ruleMatches(r: PaperRule, q: Question): boolean {
  return (
    (!r.type || q.type === r.type) &&
    (!r.difficulty || q.difficulty === r.difficulty) &&
    (!r.chapter || q.chapter.toLowerCase() === r.chapter.toLowerCase())
  );
}

function specificity(r: PaperRule): number {
  return +!!r.type + +!!r.difficulty + +!!r.chapter;
}

/** A small seeded generator so the demo draw repeats like the API's. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same draw as the API: shuffle by seed, least used first, narrow rules first, no repeats. */
export function pickQuestions(
  pool: Question[],
  secs: BlueprintSection[],
  seed: number,
): { sections: PaperSectionFull[]; shortfalls: Shortfall[] } {
  const rnd = seeded(seed);
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  order.sort((a, b) => a.used_in - b.used_in); // stable
  const refs = secs.flatMap((s, i) => s.rules.map((_, j) => ({ i, j })));
  refs.sort((a, b) => specificity(secs[b.i]!.rules[b.j]!) - specificity(secs[a.i]!.rules[a.j]!));
  const taken = new Set<string>();
  const picked = new Map<string, Question[]>();
  for (const { i, j } of refs) {
    const rule = secs[i]!.rules[j]!;
    const got: Question[] = [];
    for (const q of order) {
      if (got.length === rule.count) break;
      if (!taken.has(q.id) && ruleMatches(rule, q)) {
        taken.add(q.id);
        got.push(q);
      }
    }
    picked.set(`${i}.${j}`, got);
  }
  const shortfalls: Shortfall[] = [];
  const sections = secs.map((s, i) => {
    const questions = s.rules.flatMap((rule, j) => {
      const got = picked.get(`${i}.${j}`) ?? [];
      if (got.length < rule.count)
        shortfalls.push({
          section: i,
          rule: j,
          label: ruleLabel(rule),
          wanted: rule.count,
          found: got.length,
        });
      return got;
    });
    return {
      title: s.title.trim(),
      instructions: s.instructions.trim(),
      marks: sumMarks(questions),
      questions,
    };
  });
  return { sections, shortfalls };
}

export function sumMarks(qs: Question[]): number {
  return Math.round(qs.reduce((n, q) => n + q.marks, 0) * 100) / 100;
}

/** Recomputes section marks after editing the paper's questions. */
export function withMarks(secs: PaperSectionFull[]): PaperSectionFull[] {
  return secs.map((s) => ({ ...s, marks: sumMarks(s.questions) }));
}

export function paperTotal(secs: PaperSectionFull[]): number {
  return Math.round(secs.reduce((n, s) => n + sumMarks(s.questions), 0) * 100) / 100;
}

export function paperQuestionCount(secs: PaperSectionFull[]): number {
  return secs.reduce((n, s) => n + s.questions.length, 0);
}

/** Moves a question within its section by -1/+1. */
export function moveQuestion(
  secs: PaperSectionFull[],
  si: number,
  qi: number,
  by: -1 | 1,
): PaperSectionFull[] {
  const to = qi + by;
  const qs = secs[si]?.questions;
  if (!qs || to < 0 || to >= qs.length) return secs;
  return secs.map((s, i) => {
    if (i !== si) return s;
    const next = [...s.questions];
    [next[qi], next[to]] = [next[to]!, next[qi]!];
    return { ...s, questions: next };
  });
}

export function removeQuestion(
  secs: PaperSectionFull[],
  si: number,
  qi: number,
): PaperSectionFull[] {
  return withMarks(
    secs.map((s, i) =>
      i === si ? { ...s, questions: s.questions.filter((_, j) => j !== qi) } : s,
    ),
  );
}

/** Replaces a question with another from the pool that matches its type and difficulty (and chapter if possible). */
export function swapCandidates(
  paper: PaperSectionFull[],
  q: Question,
  pool: Question[],
): Question[] {
  const used = new Set(paper.flatMap((s) => s.questions.map((x) => x.id)));
  const same = pool
    .filter((x) => !used.has(x.id) && x.type === q.type && x.difficulty === q.difficulty)
    .sort((a, b) => a.used_in - b.used_in);
  const ch = q.chapter.toLowerCase();
  return [
    ...same.filter((x) => x.chapter.toLowerCase() === ch),
    ...same.filter((x) => x.chapter.toLowerCase() !== ch),
  ];
}

export function replaceQuestion(
  secs: PaperSectionFull[],
  si: number,
  qi: number,
  q: Question,
): PaperSectionFull[] {
  return withMarks(
    secs.map((s, i) =>
      i === si ? { ...s, questions: s.questions.map((x, j) => (j === qi ? q : x)) } : s,
    ),
  );
}

export function addQuestions(
  secs: PaperSectionFull[],
  si: number,
  qs: Question[],
): PaperSectionFull[] {
  const used = new Set(secs.flatMap((s) => s.questions.map((x) => x.id)));
  return withMarks(
    secs.map((s, i) =>
      i === si ? { ...s, questions: [...s.questions, ...qs.filter((q) => !used.has(q.id))] } : s,
    ),
  );
}

export interface PaperMeta {
  name: string;
  subject_id: string;
  class_level_id: string | null;
  duration_minutes: number;
  instructions: string;
}

export function metaErrors(m: PaperMeta): Partial<Record<keyof PaperMeta, string>> {
  const e: Partial<Record<keyof PaperMeta, string>> = {};
  const n = m.name.trim();
  if (!n || n.length > 120) e.name = 'Name the paper in up to 120 characters.';
  if (!m.subject_id) e.subject_id = 'Choose the subject.';
  if (!(
    Number.isInteger(m.duration_minutes) &&
    m.duration_minutes >= 0 &&
    m.duration_minutes <= 600
  ))
    e.duration_minutes = 'Between 0 and 600 minutes.';
  if (m.instructions.trim().length > 1000)
    e.instructions = 'Keep the instructions under 1,000 characters.';
  return e;
}

export function paperPayload(
  meta: PaperMeta,
  secs: PaperSectionFull[],
  blueprint: BlueprintSection[],
  status: QPaperStatus,
): QPaperInput {
  return {
    name: meta.name.trim(),
    subject_id: meta.subject_id,
    class_level_id: meta.class_level_id || null,
    duration_minutes: meta.duration_minutes,
    instructions: meta.instructions.trim(),
    sections: secs.map((s) => ({
      title: s.title.trim(),
      instructions: s.instructions.trim(),
      question_ids: s.questions.map((q) => q.id),
    })),
    blueprint,
    status,
  };
}

/** "a", "b", … for MCQ options. */
export function optionLetter(i: number): string {
  return String.fromCharCode(97 + i);
}

/** The answer-key line for a question. */
export function answerLine(q: Question): string {
  if (q.type === 'mcq')
    return q.options
      .map((o, i) => (o.correct ? `(${optionLetter(i)}) ${o.text}` : ''))
      .filter(Boolean)
      .join('; ');
  if (q.type === 'true_false') return q.answer === 'true' ? 'True' : 'False';
  return q.answer || '—';
}

/** Question numbers run on across sections: the first question of section si. */
export function firstNumber(secs: PaperSectionFull[], si: number): number {
  return secs.slice(0, si).reduce((n, s) => n + s.questions.length, 0) + 1;
}

/** "45 min" / "1 h 30 min". */
export function durationLabel(min: number): string {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** Marks without trailing zeros. */
export function marksLabel(n: number): string {
  return String(Math.round(n * 100) / 100);
}
