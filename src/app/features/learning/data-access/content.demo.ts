import {
  HOUR,
  MY_CHILDREN,
  SECTIONS,
  STUDENTS,
  SUBJECTS,
  demoTargets,
  fail,
  invalid,
} from './homework.demo';
import type { Attachment, FileLink, Target } from './homework.models';
import {
  isCorrect,
  questionProblem,
  type Attempt,
  type Material,
  type MaterialInput,
  type MyMaterial,
  type MyQuiz,
  type MyQuizSummary,
  type Question,
  type Quiz,
  type QuizInput,
  type QuizRosterEntry,
  type QuizState,
  type QuizSummary,
  type ResponseValue,
} from './content.models';

/** Must match the API's grace after an attempt's deadline (D057). */
const GRACE = 30_000;
let seq = 0;
const nid = (p: string) => `${p}-c${++seq}`;

interface StoredMaterial extends Omit<Material, 'class_name' | 'subject_name' | 'can_edit'> {
  body: string | null;
}
interface StoredAttempt extends Omit<Attempt, 'questions' | 'total_marks'> {
  answers: Record<string, ResponseValue>;
  order: string[];
}
interface StoredQuiz {
  id: string;
  section_id: string;
  subject_id: string;
  title: string;
  instructions: string | null;
  opens_at: string;
  closes_at: string;
  duration_min: number | null;
  max_attempts: number;
  shuffle: boolean;
  status: 'draft' | 'published';
  published_at: string | null;
  questions: Required<Question>[];
  attempts: StoredAttempt[];
  created_at: string;
}

const iso = (ms: number) => new Date(ms).toISOString();
const className = (id: string) => SECTIONS.find((s) => s.class_id === id)!.class_name;
const subjectName = (id: string) => SUBJECTS.find((s) => s.id === id)!.name;

/** In-memory study materials and quizzes for the demo workspace. */
export class ContentDemoBackend {
  private files = new Map<string, Attachment>();
  private materials: StoredMaterial[] = [];
  private quizzes: StoredQuiz[] = [];

  constructor() {
    const now = Date.now();
    const chart = this.registerFile('times-tables.pdf', 'application/pdf', 64_000);
    const m = (
      subject: string,
      title: string,
      kind: Material['kind'],
      extra: Partial<StoredMaterial>,
      ago: number,
    ) =>
      this.materials.push({
        id: nid('mat'),
        branch_id: 'b-main',
        class_id: 'cls-5',
        subject_id: subject,
        title,
        description: null,
        kind,
        file: null,
        url: null,
        body: null,
        published: true,
        created_by_name: 'Sana Malik',
        created_at: iso(now - ago * HOUR),
        ...extra,
      });
    m(
      'sub-sci',
      'Plant cells (draft)',
      'note',
      { body: 'Cell wall, membrane …', published: false },
      1,
    );
    m('sub-eng', 'Grammar: nouns and verbs', 'link', { url: 'https://example.com/grammar' }, 20);
    m('sub-math', 'Times tables chart', 'file', { file: chart }, 30);
    m(
      'sub-math',
      'Fractions explained',
      'note',
      {
        description: 'Read before Thursday’s class.',
        body: 'A fraction is part of a whole. The top number is the numerator; the bottom number is the denominator.',
      },
      48,
    );

    const q = (
      section: string,
      subject: string,
      title: string,
      opens: number,
      closes: number,
      questions: Omit<Required<Question>, 'id'>[],
      extra: Partial<StoredQuiz> = {},
    ): StoredQuiz => {
      const z: StoredQuiz = {
        id: nid('quiz'),
        section_id: section,
        subject_id: subject,
        title,
        instructions: null,
        opens_at: iso(now + opens * HOUR),
        closes_at: iso(now + closes * HOUR),
        duration_min: null,
        max_attempts: 1,
        shuffle: false,
        status: 'published',
        published_at: iso(now + opens * HOUR),
        questions: questions.map((x) => ({ ...x, id: nid('q') })),
        attempts: [],
        created_at: iso(now + opens * HOUR - HOUR),
        ...extra,
      };
      this.quizzes.push(z);
      return z;
    };
    const fractions = q(
      'sec-5a',
      'sub-math',
      'Fractions check',
      -1,
      48,
      [
        {
          kind: 'mcq',
          prompt: '1/2 + 1/4 = ?',
          options: ['3/4', '2/6', '1/8'],
          answer: 0,
          marks: 2,
        },
        {
          kind: 'true_false',
          prompt: '1/3 is bigger than 1/2.',
          options: [],
          answer: false,
          marks: 1,
        },
        {
          kind: 'short',
          prompt: 'What is the top number of a fraction called?',
          options: [],
          answer: ['numerator'],
          marks: 2,
        },
      ],
      {
        duration_min: 15,
        max_attempts: 2,
        instructions: 'Work it out on paper first. You have 15 minutes.',
      },
    );
    this.addAttempt(fractions, 'st-sara', now - 0.5 * HOUR, {
      [fractions.questions[0].id]: 0,
      [fractions.questions[1].id]: true,
      [fractions.questions[2].id]: 'Numerator',
    });
    const spelling = q('sec-5a', 'sub-eng', 'Spelling test', -120, -48, [
      {
        kind: 'multi',
        prompt: 'Which words are spelled correctly?',
        options: ['necessary', 'recieve', 'separate'],
        answer: [0, 2],
        marks: 2,
      },
      {
        kind: 'short',
        prompt: 'Spell the plural of “child”.',
        options: [],
        answer: ['children'],
        marks: 2,
      },
    ]);
    this.addAttempt(spelling, 'st-ali', now - 100 * HOUR, {
      [spelling.questions[0].id]: [0],
      [spelling.questions[1].id]: 'children',
    });
    q(
      'sec-5b',
      'sub-sci',
      'Parts of a plant',
      24,
      72,
      [{ kind: 'true_false', prompt: 'Roots take in water.', options: [], answer: true, marks: 1 }],
      { status: 'draft', published_at: null },
    );
  }

  private addAttempt(
    z: StoredQuiz,
    student: string,
    at: number,
    answers: Record<string, ResponseValue>,
  ) {
    const a: StoredAttempt = {
      id: nid('att'),
      student_id: student,
      attempt_no: z.attempts.filter((x) => x.student_id === student).length + 1,
      started_at: iso(at - 5 * 60_000),
      deadline_at: iso(at + 10 * 60_000),
      submitted_at: iso(at),
      score: null,
      answers,
      order: z.questions.map((x) => x.id),
    };
    a.score = this.score(z, a.answers);
    z.attempts.push(a);
  }

  private score(z: StoredQuiz, answers: Record<string, ResponseValue>): number {
    return z.questions.reduce((t, x) => t + (isCorrect(x, answers[x.id]) ? x.marks : 0), 0);
  }

  registerFile(name: string, mime: string, size: number): Attachment {
    const f = { id: nid('file'), file_name: name, mime, size_bytes: size };
    this.files.set(f.id, f);
    return f;
  }

  targets(): Target[] {
    return demoTargets();
  }

  // ---- materials ----

  private material(s: StoredMaterial, withBody: boolean): Material {
    return {
      ...s,
      body: withBody ? s.body : undefined,
      class_name: className(s.class_id),
      subject_name: subjectName(s.subject_id),
      can_edit: true,
    };
  }

  private getMaterial(id: string): StoredMaterial {
    const s = this.materials.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Study material not found.');
    return s;
  }

  materialList(f: { class_id?: string; subject_id?: string }): {
    data: Material[];
    meta: { has_more: boolean };
  } {
    const data = this.materials
      .filter(
        (s) =>
          (!f.class_id || s.class_id === f.class_id) &&
          (!f.subject_id || s.subject_id === f.subject_id),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((s) => this.material(s, false));
    return { data, meta: { has_more: false } };
  }

  materialGet(id: string): Material {
    return this.material(this.getMaterial(id), true);
  }

  saveMaterial(id: string | null, input: MaterialInput): Material {
    if (!input.title.trim()) throw invalid('title', 'Enter a title.');
    if (input.kind === 'file' && !input.file_id) throw invalid('file_id', 'Attach a file.');
    if (input.kind === 'link' && !/^https?:\/\/\S+\.\S+/.test(input.url?.trim() ?? ''))
      throw invalid('url', 'Enter a web address starting with http:// or https://.');
    if (input.kind === 'note' && !input.body?.trim()) throw invalid('body', 'Write the note.');
    const fields = {
      title: input.title.trim(),
      description: input.description?.trim() || null,
      kind: input.kind,
      file: input.kind === 'file' ? (this.files.get(input.file_id!) ?? null) : null,
      url: input.kind === 'link' ? input.url!.trim() : null,
      body: input.kind === 'note' ? input.body!.trim() : null,
      published: input.published,
    };
    if (id) {
      const s = this.getMaterial(id);
      if (s.class_id !== input.class_id || s.subject_id !== input.subject_id)
        throw invalid(
          'class_id',
          'A material’s class and subject can’t change; add a new one instead.',
        );
      Object.assign(s, fields);
      return this.material(s, true);
    }
    const s: StoredMaterial = {
      id: nid('mat'),
      branch_id: 'b-main',
      class_id: input.class_id,
      subject_id: input.subject_id,
      created_by_name: 'Demo Owner',
      created_at: new Date().toISOString(),
      ...fields,
    };
    this.materials.push(s);
    return this.material(s, true);
  }

  removeMaterial(id: string): void {
    this.getMaterial(id);
    this.materials = this.materials.filter((x) => x.id !== id);
  }

  materialLink(id: string): FileLink {
    const s = this.getMaterial(id);
    if (!s.file) throw fail(404, 'not_found', 'File not found.');
    return { file_name: s.file.file_name, url: '', expires_at: new Date().toISOString() };
  }

  // ---- quizzes (staff) ----

  private getQuiz(id: string): StoredQuiz {
    const z = this.quizzes.find((x) => x.id === id);
    if (!z) throw fail(404, 'not_found', 'Quiz not found.');
    return z;
  }

  private sweep(z: StoredQuiz): void {
    const cutoff = Date.now() - GRACE;
    for (const a of z.attempts)
      if (!a.submitted_at && Date.parse(a.deadline_at) < cutoff) {
        a.submitted_at = a.deadline_at;
        a.score = this.score(z, a.answers);
      }
  }

  private total(z: StoredQuiz): number {
    return z.questions.reduce((t, x) => t + x.marks, 0);
  }

  private summary(z: StoredQuiz): QuizSummary {
    const sec = SECTIONS.find((s) => s.id === z.section_id)!;
    return {
      id: z.id,
      branch_id: 'b-main',
      section_id: z.section_id,
      section_name: sec.name,
      class_name: sec.class_name,
      subject_id: z.subject_id,
      subject_name: subjectName(z.subject_id),
      title: z.title,
      opens_at: z.opens_at,
      closes_at: z.closes_at,
      duration_min: z.duration_min,
      max_attempts: z.max_attempts,
      status: z.status,
      total_marks: this.total(z),
      question_count: z.questions.length,
      taken_count: new Set(z.attempts.map((a) => a.student_id)).size,
      student_count: STUDENTS.filter((s) => s.section_id === z.section_id).length,
    };
  }

  private detail(z: StoredQuiz): Quiz {
    return {
      ...this.summary(z),
      instructions: z.instructions,
      shuffle: z.shuffle,
      published_at: z.published_at,
      attempt_count: z.attempts.length,
      questions: z.questions.map((x) => ({ ...x })),
      created_by_name: 'Sana Malik',
      can_edit: true,
    };
  }

  quizList(f: { section_id?: string; status?: string }): {
    data: QuizSummary[];
    meta: { has_more: boolean };
  } {
    const data = this.quizzes
      .filter(
        (z) =>
          (!f.section_id || z.section_id === f.section_id) && (!f.status || z.status === f.status),
      )
      .sort((a, b) => b.opens_at.localeCompare(a.opens_at))
      .map((z) => this.summary(z));
    return { data, meta: { has_more: false } };
  }

  quiz(id: string): Quiz {
    return this.detail(this.getQuiz(id));
  }

  saveQuiz(id: string | null, input: QuizInput): Quiz {
    if (!input.title.trim()) throw invalid('title', 'Enter a title.');
    if (Date.parse(input.closes_at) <= Date.parse(input.opens_at))
      throw invalid('closes_at', 'The quiz must close after it opens.');
    if (
      !demoTargets().some(
        (t) => t.section_id === input.section_id && t.subject_id === input.subject_id,
      )
    )
      throw invalid('subject_id', 'This subject isn’t taught in the section’s class.');
    input.questions?.forEach((x, i) => {
      const p = questionProblem(x);
      if (p) throw invalid(`questions[${i}].prompt`, p);
    });
    const z = id ? this.getQuiz(id) : null;
    if (
      z?.attempts.length &&
      (input.questions || z.section_id !== input.section_id || z.subject_id !== input.subject_id)
    )
      throw fail(
        409,
        'quiz_locked',
        'Students have started this quiz; its questions and section can’t change.',
      );
    const questions =
      input.questions?.map((x) => ({ ...x, id: nid('q') }) as Required<Question>) ??
      z?.questions ??
      [];
    const publishing = input.publish && z?.status !== 'published';
    if ((publishing || z?.status === 'published') && !questions.length)
      throw fail(422, 'no_questions', 'Add at least one question before publishing.');
    if (publishing && Date.parse(input.closes_at) <= Date.now())
      throw invalid('closes_at', 'The quiz must close in the future.');
    const fields = {
      section_id: input.section_id,
      subject_id: input.subject_id,
      title: input.title.trim(),
      instructions: input.instructions?.trim() || null,
      opens_at: input.opens_at,
      closes_at: input.closes_at,
      duration_min: input.duration_min ?? null,
      max_attempts: input.max_attempts,
      shuffle: input.shuffle,
      questions,
    };
    if (z) {
      Object.assign(z, fields);
      if (publishing)
        Object.assign(z, { status: 'published', published_at: new Date().toISOString() });
      return this.detail(z);
    }
    const created: StoredQuiz = {
      id: nid('quiz'),
      status: input.publish ? 'published' : 'draft',
      published_at: input.publish ? new Date().toISOString() : null,
      attempts: [],
      created_at: new Date().toISOString(),
      ...fields,
    };
    this.quizzes.push(created);
    return this.detail(created);
  }

  publishQuiz(id: string): Quiz {
    const z = this.getQuiz(id);
    if (z.status !== 'draft')
      throw fail(409, 'already_published', 'This quiz is already published.');
    if (!z.questions.length)
      throw fail(422, 'no_questions', 'Add at least one question before publishing.');
    if (Date.parse(z.closes_at) <= Date.now())
      throw invalid('closes_at', 'The quiz must close in the future.');
    z.status = 'published';
    z.published_at = new Date().toISOString();
    return this.detail(z);
  }

  removeQuiz(id: string): void {
    const z = this.getQuiz(id);
    if (z.attempts.length)
      throw fail(409, 'has_attempts', 'Students have taken this quiz; it can’t be deleted.');
    this.quizzes = this.quizzes.filter((x) => x !== z);
  }

  results(id: string): QuizRosterEntry[] {
    const z = this.getQuiz(id);
    this.sweep(z);
    return STUDENTS.filter((s) => s.section_id === z.section_id).map((s) => {
      const mine = z.attempts.filter((a) => a.student_id === s.id);
      const done = mine.filter((a) => a.submitted_at);
      return {
        student_id: s.id,
        admission_no: s.admission_no,
        full_name: s.full_name,
        roll_no: s.roll_no,
        attempts: mine.length,
        best_score: done.length ? Math.max(...done.map((a) => a.score ?? 0)) : null,
        last_submitted_at: done.length ? done[done.length - 1].submitted_at : null,
        in_progress: mine.some((a) => !a.submitted_at),
      };
    });
  }

  private view(z: StoredQuiz, a: StoredAttempt, withQuestions: boolean, review: boolean): Attempt {
    const { answers, order, ...rest } = a;
    const out: Attempt = { ...rest, total_marks: this.total(z) };
    if (!withQuestions && !review) return out;
    out.questions = order
      .map((qid) => z.questions.find((x) => x.id === qid))
      .filter((x): x is Required<Question> => !!x)
      .map((x) => {
        const response = answers[x.id] ?? null;
        const base = {
          id: x.id,
          kind: x.kind,
          prompt: x.prompt,
          options: x.options,
          marks: x.marks,
          response,
        };
        if (!review) return base;
        const correct = isCorrect(x, response);
        return { ...base, correct, awarded: correct ? x.marks : 0, answer: x.answer };
      });
    return out;
  }

  studentAttempts(id: string, studentId: string): Attempt[] {
    const z = this.getQuiz(id);
    this.sweep(z);
    return z.attempts
      .filter((a) => a.student_id === studentId)
      .map((a) => this.view(z, a, false, !!a.submitted_at));
  }

  // ---- families ----

  private child(studentId: string) {
    if (!MY_CHILDREN.includes(studentId)) throw fail(404, 'not_found', 'Student not found.');
    return STUDENTS.find((s) => s.id === studentId)!;
  }

  myMaterials(
    studentId: string,
    subjectId?: string,
  ): { data: MyMaterial[]; meta: { has_more: boolean } } {
    const st = this.child(studentId);
    const cls = SECTIONS.find((s) => s.id === st.section_id)!.class_id;
    const data = this.materials
      .filter(
        (m) => m.published && m.class_id === cls && (!subjectId || m.subject_id === subjectId),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((m) => ({
        id: m.id,
        subject_id: m.subject_id,
        subject_name: subjectName(m.subject_id),
        title: m.title,
        description: m.description,
        kind: m.kind,
        file: m.file,
        url: m.url,
        body: m.body,
        created_at: m.created_at,
      }));
    return { data, meta: { has_more: false } };
  }

  myMaterialLink(id: string, studentId: string): FileLink {
    if (!this.myMaterials(studentId).data.some((m) => m.id === id))
      throw fail(404, 'not_found', 'Study material not found.');
    return this.materialLink(id);
  }

  private state(z: StoredQuiz, studentId: string): QuizState {
    const now = Date.now();
    const mine = z.attempts.filter((a) => a.student_id === studentId);
    if (mine.some((a) => !a.submitted_at)) return 'in_progress';
    if (now < Date.parse(z.opens_at)) return 'upcoming';
    if (now >= Date.parse(z.closes_at)) return 'closed';
    if (mine.length >= z.max_attempts) return 'done';
    return 'open';
  }

  myQuizzes(studentId: string): { data: MyQuizSummary[]; meta: { has_more: boolean } } {
    const st = this.child(studentId);
    const data = this.quizzes
      .filter((z) => z.status === 'published' && z.section_id === st.section_id)
      .sort((a, b) => b.opens_at.localeCompare(a.opens_at))
      .map((z) => {
        this.sweep(z);
        const done = z.attempts.filter((a) => a.student_id === studentId && a.submitted_at);
        return {
          id: z.id,
          subject_id: z.subject_id,
          subject_name: subjectName(z.subject_id),
          title: z.title,
          opens_at: z.opens_at,
          closes_at: z.closes_at,
          duration_min: z.duration_min,
          max_attempts: z.max_attempts,
          total_marks: this.total(z),
          question_count: z.questions.length,
          attempts: z.attempts.filter((a) => a.student_id === studentId).length,
          best_score: done.length ? Math.max(...done.map((a) => a.score ?? 0)) : null,
          state: this.state(z, studentId),
        };
      });
    return { data, meta: { has_more: false } };
  }

  private mine(id: string, studentId: string): StoredQuiz {
    const st = this.child(studentId);
    const z = this.quizzes.find((x) => x.id === id && x.status === 'published');
    if (
      !z ||
      (z.section_id !== st.section_id && !z.attempts.some((a) => a.student_id === studentId))
    )
      throw fail(404, 'not_found', 'Quiz not found.');
    this.sweep(z);
    return z;
  }

  myQuiz(id: string, studentId: string): MyQuiz {
    const z = this.mine(id, studentId);
    const sec = SECTIONS.find((s) => s.id === z.section_id)!;
    const review = Date.now() >= Date.parse(z.closes_at);
    const mine = z.attempts.filter((a) => a.student_id === studentId);
    const cur = mine.find((a) => !a.submitted_at);
    const state = this.state(z, studentId);
    return {
      id: z.id,
      subject_name: subjectName(z.subject_id),
      section_name: sec.name,
      class_name: sec.class_name,
      title: z.title,
      instructions: z.instructions,
      opens_at: z.opens_at,
      closes_at: z.closes_at,
      duration_min: z.duration_min,
      max_attempts: z.max_attempts,
      total_marks: this.total(z),
      question_count: z.questions.length,
      state,
      attempts: mine.filter((a) => a.submitted_at).map((a) => this.view(z, a, false, review)),
      current: cur ? this.view(z, cur, true, false) : null,
      can_start: state === 'open',
      review,
    };
  }

  start(id: string, studentId: string): MyQuiz {
    const z = this.mine(id, studentId);
    const mine = z.attempts.filter((a) => a.student_id === studentId);
    if (!mine.some((a) => !a.submitted_at)) {
      const now = Date.now();
      if (now < Date.parse(z.opens_at) || now >= Date.parse(z.closes_at))
        throw fail(422, 'quiz_not_open', 'This quiz isn’t open right now.');
      if (mine.length >= z.max_attempts)
        throw fail(422, 'no_attempts_left', 'All attempts have been used.');
      const closes = Date.parse(z.closes_at);
      const deadline = z.duration_min ? Math.min(now + z.duration_min * 60_000, closes) : closes;
      const order = z.questions.map((x) => x.id);
      if (z.shuffle) order.sort(() => Math.random() - 0.5);
      z.attempts.push({
        id: nid('att'),
        student_id: studentId,
        attempt_no: mine.length + 1,
        started_at: iso(now),
        deadline_at: iso(deadline),
        submitted_at: null,
        score: null,
        answers: {},
        order,
      });
    }
    return this.myQuiz(id, studentId);
  }

  save(
    id: string,
    attemptId: string,
    studentId: string,
    answers: Record<string, ResponseValue>,
    submit: boolean,
  ): MyQuiz {
    const z = this.mine(id, studentId);
    const a = z.attempts.find((x) => x.id === attemptId && x.student_id === studentId);
    if (!a) throw fail(404, 'not_found', 'Attempt not found.');
    if (a.submitted_at)
      throw fail(409, 'attempt_submitted', 'This attempt has already been submitted.');
    const kept: Record<string, ResponseValue> = {};
    for (const x of z.questions)
      if (answers[x.id] !== undefined && answers[x.id] !== null) kept[x.id] = answers[x.id];
    a.answers = kept;
    if (submit) {
      a.submitted_at = new Date().toISOString();
      a.score = this.score(z, kept);
    }
    return this.myQuiz(id, studentId);
  }
}
