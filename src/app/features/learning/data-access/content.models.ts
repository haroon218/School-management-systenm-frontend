/** Study materials and quizzes (M11 3.11, D057). Families take quizzes for their child in the parent portal. */
import type { Attachment, Target } from './homework.models';

export type MaterialKind = 'file' | 'link' | 'note';
export type QuestionKind = 'mcq' | 'multi' | 'true_false' | 'short';
export type QuizState = 'upcoming' | 'open' | 'in_progress' | 'done' | 'closed';

export interface Material {
  id: string;
  branch_id: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description: string | null;
  kind: MaterialKind;
  file: Attachment | null;
  url: string | null;
  body?: string | null;
  published: boolean;
  created_by_name: string;
  created_at: string;
  can_edit: boolean;
}

export interface MaterialInput {
  class_id: string;
  subject_id: string;
  title: string;
  description?: string;
  kind: MaterialKind;
  file_id?: string;
  url?: string;
  body?: string;
  published: boolean;
}

export interface MyMaterial {
  id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description: string | null;
  kind: MaterialKind;
  file: Attachment | null;
  url: string | null;
  body: string | null;
  created_at: string;
}

/** mcq: index; multi: indexes; true_false: boolean; short: accepted answers. */
export type AnswerValue = number | number[] | boolean | string[];
/** A family's response: mcq index, multi indexes, true/false, or text. */
export type ResponseValue = number | number[] | boolean | string;

export interface Question {
  id?: string;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  answer: AnswerValue;
  marks: number;
}

export interface QuizSummary {
  id: string;
  branch_id: string;
  section_id: string;
  section_name: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  title: string;
  opens_at: string;
  closes_at: string;
  duration_min: number | null;
  max_attempts: number;
  status: 'draft' | 'published';
  total_marks: number;
  question_count: number;
  taken_count: number;
  student_count: number;
}

export interface Quiz extends QuizSummary {
  instructions: string | null;
  shuffle: boolean;
  published_at: string | null;
  attempt_count: number;
  questions: Question[];
  created_by_name: string;
  can_edit: boolean;
}

export interface QuizInput {
  section_id: string;
  subject_id: string;
  title: string;
  instructions?: string;
  opens_at: string;
  closes_at: string;
  duration_min?: number;
  max_attempts: number;
  shuffle: boolean;
  /** Left out: keep the questions (required once anyone has started). */
  questions?: Question[];
  publish?: boolean;
}

export interface QuizRosterEntry {
  student_id: string;
  admission_no: string;
  full_name: string;
  roll_no: string;
  attempts: number;
  best_score: number | null;
  last_submitted_at: string | null;
  in_progress: boolean;
}

export interface AttemptQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  marks: number;
  response: ResponseValue | null;
  correct?: boolean;
  awarded?: number;
  answer?: AnswerValue;
}

export interface Attempt {
  id: string;
  student_id: string;
  attempt_no: number;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  score: number | null;
  total_marks: number;
  questions?: AttemptQuestion[];
}

export interface MyQuizSummary {
  id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  opens_at: string;
  closes_at: string;
  duration_min: number | null;
  max_attempts: number;
  total_marks: number;
  question_count: number;
  attempts: number;
  best_score: number | null;
  state: QuizState;
}

export interface MyQuiz {
  id: string;
  subject_name: string;
  section_name: string;
  class_name: string;
  title: string;
  instructions: string | null;
  opens_at: string;
  closes_at: string;
  duration_min: number | null;
  max_attempts: number;
  total_marks: number;
  question_count: number;
  state: QuizState;
  attempts: Attempt[];
  current: Attempt | null;
  can_start: boolean;
  review: boolean;
}

export const MATERIAL_KINDS: Record<
  MaterialKind,
  { label: string; icon: 'paperclip' | 'globe' | 'file-text' }
> = {
  file: { label: 'File', icon: 'paperclip' },
  link: { label: 'Link', icon: 'globe' },
  note: { label: 'Note', icon: 'file-text' },
};

export const QUESTION_KINDS: Record<QuestionKind, string> = {
  mcq: 'Multiple choice',
  multi: 'Choose all that apply',
  true_false: 'True or false',
  short: 'Short answer',
};

export const QUIZ_STATE: Record<
  QuizState,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  upcoming: { label: 'Opens soon', tone: 'neutral' },
  open: { label: 'Open', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export const CONTENT_ERRORS: Record<string, string> = {
  not_your_class: 'You can only add content for the classes and subjects you teach.',
  year_closed: 'This academic year is closed.',
  already_published: 'This quiz is already published.',
  no_questions: 'Add at least one question before publishing.',
  quiz_locked: 'Students have started this quiz; its questions and section can’t change.',
  has_attempts: 'Students have taken this quiz; it can’t be deleted.',
  quiz_not_open: 'This quiz isn’t open right now.',
  no_attempts_left: 'All attempts have been used.',
  time_up: 'Time is up; the answers saved before the deadline were submitted.',
  attempt_submitted: 'This attempt has already been submitted.',
};

/** Distinct class subjects from section targets (materials belong to a class). */
export function classSubjects(
  targets: Target[],
): { id: string; name: string; subjects: { id: string; name: string }[] }[] {
  const out = new Map<
    string,
    { id: string; name: string; subjects: { id: string; name: string }[] }
  >();
  for (const t of targets) {
    let c = out.get(t.class_id);
    if (!c) out.set(t.class_id, (c = { id: t.class_id, name: t.class_name, subjects: [] }));
    if (!c.subjects.some((j) => j.id === t.subject_id))
      c.subjects.push({ id: t.subject_id, name: t.subject_name });
  }
  return [...out.values()];
}

/** A blank question of a kind. */
export function blankQuestion(kind: QuestionKind): Question {
  switch (kind) {
    case 'mcq':
      return { kind, prompt: '', options: ['', ''], answer: 0, marks: 1 };
    case 'multi':
      return { kind, prompt: '', options: ['', '', ''], answer: [], marks: 1 };
    case 'true_false':
      return { kind, prompt: '', options: [], answer: true, marks: 1 };
    case 'short':
      return { kind, prompt: '', options: [], answer: [''], marks: 1 };
  }
}

/** Checks a question in the builder; returns the problem, or null. */
export function questionProblem(q: Question): string | null {
  if (!q.prompt.trim()) return 'Write the question.';
  if (!Number.isInteger(q.marks) || q.marks < 1 || q.marks > 100)
    return 'Marks must be a whole number from 1 to 100.';
  if (q.kind === 'mcq' || q.kind === 'multi') {
    if (q.options.length < 2 || q.options.some((o) => !o.trim()))
      return 'Give at least two options, none empty.';
    if (q.kind === 'mcq' && !(typeof q.answer === 'number' && q.answer < q.options.length))
      return 'Mark the correct option.';
    if (q.kind === 'multi' && !(Array.isArray(q.answer) && q.answer.length))
      return 'Mark at least one correct option.';
  }
  if (q.kind === 'short' && !(q.answer as string[]).some((a) => a.trim()))
    return 'Give at least one accepted answer.';
  return null;
}

/** The question as sent to the API (trimmed, blanks dropped). */
export function cleanQuestion(q: Question): Question {
  const out: Question = {
    kind: q.kind,
    prompt: q.prompt.trim(),
    options: q.options.map((o) => o.trim()),
    answer: q.answer,
    marks: q.marks,
  };
  if (q.kind === 'short') out.answer = (q.answer as string[]).map((a) => a.trim()).filter(Boolean);
  if (q.kind === 'multi') out.answer = [...new Set(q.answer as number[])].sort((a, b) => a - b);
  if (q.kind === 'true_false' || q.kind === 'short') out.options = [];
  return out;
}

const norm = (s: string) => s.trim().toLowerCase().split(/\s+/).join(' ');

/** Auto-marking, mirroring the API (all-or-nothing; short answers ignore case and spacing). */
export function isCorrect(q: Question, r: ResponseValue | null | undefined): boolean {
  if (r === null || r === undefined) return false;
  switch (q.kind) {
    case 'mcq':
      return r === q.answer;
    case 'multi': {
      const a = [...new Set(q.answer as number[])].sort((x, y) => x - y);
      const b = Array.isArray(r) ? [...new Set(r as number[])].sort((x, y) => x - y) : [];
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    case 'true_false':
      return r === q.answer;
    case 'short':
      return (
        typeof r === 'string' &&
        norm(r) !== '' &&
        (q.answer as string[]).some((a) => norm(a) === norm(r))
      );
  }
}

/** Remaining time as m:ss (or h:mm:ss), never negative. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Human text for a response, for the review. */
export function describeResponse(q: { kind: QuestionKind; options: string[] }, r: unknown): string {
  if (r === null || r === undefined || r === '') return 'No answer';
  switch (q.kind) {
    case 'mcq':
      return q.options[r as number] ?? 'No answer';
    case 'multi':
      return (r as number[]).map((i) => q.options[i]).join(', ') || 'No answer';
    case 'true_false':
      return r ? 'True' : 'False';
    case 'short':
      return Array.isArray(r) ? (r as string[]).join(' / ') : String(r);
  }
}
