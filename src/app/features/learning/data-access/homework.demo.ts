import { HttpErrorResponse } from '@angular/common/http';
import type {
  Attachment,
  Child,
  FileLink,
  Homework,
  HomeworkFilter,
  HomeworkInput,
  HomeworkSummary,
  MyHomework,
  MyHomeworkSummary,
  ReviewInput,
  RosterEntry,
  SubmitInput,
  Target,
  WorkStatus,
} from './homework.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });
export const invalid = (field: string, message: string) =>
  new HttpErrorResponse({
    status: 422,
    error: {
      type: '',
      title: 'Unprocessable Entity',
      status: 422,
      code: 'validation_failed',
      detail: 'One or more fields are invalid.',
      errors: [{ field, code: 'invalid', message }],
    },
  });

export const HOUR = 3600_000;
let seq = 0;
const nid = (p: string) => `${p}-h${++seq}`;
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const SECTIONS = [
  { id: 'sec-5a', name: 'A', class_id: 'cls-5', class_name: 'Grade 5' },
  { id: 'sec-5b', name: 'B', class_id: 'cls-5', class_name: 'Grade 5' },
  { id: 'sec-6a', name: 'A', class_id: 'cls-6', class_name: 'Grade 6' },
];
export const SUBJECTS = [
  { id: 'sub-math', name: 'Mathematics' },
  { id: 'sub-eng', name: 'English' },
  { id: 'sub-sci', name: 'Science' },
];
export const STUDENTS: {
  id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  section_id: string;
}[] = [
  {
    id: 'st-ali',
    full_name: 'Ali Raza',
    admission_no: 'ADM-0101',
    roll_no: '1',
    section_id: 'sec-5a',
  },
  {
    id: 'st-sara',
    full_name: 'Sara Khan',
    admission_no: 'ADM-0102',
    roll_no: '2',
    section_id: 'sec-5a',
  },
  {
    id: 'st-hamza',
    full_name: 'Hamza Iqbal',
    admission_no: 'ADM-0103',
    roll_no: '3',
    section_id: 'sec-5a',
  },
  {
    id: 'st-zara',
    full_name: 'Zara Ahmed',
    admission_no: 'ADM-0104',
    roll_no: '1',
    section_id: 'sec-5b',
  },
  {
    id: 'st-omar',
    full_name: 'Omar Farooq',
    admission_no: 'ADM-0201',
    roll_no: '1',
    section_id: 'sec-6a',
  },
];
/** The demo user is also the guardian of these children. */
export const MY_CHILDREN = ['st-ali'];

interface Sub {
  student_id: string;
  status: WorkStatus;
  submitted_at: string;
  late: boolean;
  content: string | null;
  attachments: string[];
  marks: number | null;
  feedback: string | null;
  graded_at: string | null;
}

interface Stored {
  id: string;
  section_id: string;
  subject_id: string;
  title: string;
  description: string | null;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  status: 'draft' | 'published';
  published_at: string | null;
  attachments: string[];
  created_at: string;
  subs: Sub[];
}

/** Homework over in-memory classes and students, with the API's rules (D056). */
/** Every section subject (the demo user is the owner). */
export function demoTargets(): Target[] {
  return SECTIONS.flatMap((s) =>
    SUBJECTS.map((j) => ({
      section_id: s.id,
      section_name: s.name,
      class_id: s.class_id,
      class_name: s.class_name,
      branch_id: 'b-main',
      subject_id: j.id,
      subject_name: j.name,
    })),
  );
}

export class HomeworkDemoBackend {
  private items: Stored[] = [];
  private files = new Map<string, Attachment>();

  constructor() {
    const now = Date.now();
    const sheet = this.addFile('fractions-worksheet.pdf', 'application/pdf', 182_000);
    const a = this.seed('sec-5a', 'sub-math', 'Fractions worksheet', now + 48 * HOUR, 10, [
      sheet.id,
    ]);
    a.description = 'Complete exercises 1 to 10 on page 42. Show your working.';
    a.subs.push({
      student_id: 'st-sara',
      status: 'submitted',
      submitted_at: new Date(now - 2 * HOUR).toISOString(),
      late: false,
      content: 'All ten done, working shown.',
      attachments: [this.addFile('sara-fractions.pdf', 'application/pdf', 90_000).id],
      marks: null,
      feedback: null,
      graded_at: null,
    });
    const b = this.seed(
      'sec-5a',
      'sub-eng',
      'Book report: Charlotte’s Web',
      now - 24 * HOUR,
      20,
      [],
    );
    b.allow_late = true;
    b.subs.push({
      student_id: 'st-ali',
      status: 'graded',
      submitted_at: new Date(now - 30 * HOUR).toISOString(),
      late: false,
      content: 'Wilbur learns that friendship ...',
      attachments: [],
      marks: 16,
      feedback: 'Lovely summary. Check your spelling.',
      graded_at: new Date(now - 4 * HOUR).toISOString(),
    });
    const c = this.seed('sec-5b', 'sub-sci', 'Plant cell diagram', now + 72 * HOUR, null, []);
    c.status = 'draft';
    c.published_at = null;
  }

  private addFile(name: string, mime: string, size: number): Attachment {
    const f = { id: nid('file'), file_name: name, mime, size_bytes: size };
    this.files.set(f.id, f);
    return f;
  }

  private seed(
    section: string,
    subject: string,
    title: string,
    due: number,
    max: number | null,
    files: string[],
  ): Stored {
    const s: Stored = {
      id: nid('hw'),
      section_id: section,
      subject_id: subject,
      title,
      description: null,
      assigned_on: isoDay(new Date(due - 72 * HOUR)),
      due_at: new Date(due).toISOString(),
      max_marks: max,
      allow_late: false,
      status: 'published',
      published_at: new Date(due - 72 * HOUR).toISOString(),
      attachments: files,
      created_at: new Date(due - 72 * HOUR).toISOString(),
      subs: [],
    };
    this.items.push(s);
    return s;
  }

  /** Registers an upload made in the demo (no storage). */
  registerFile(name: string, mime: string, size: number): Attachment {
    return this.addFile(name, mime, size);
  }

  targets(): Target[] {
    return demoTargets();
  }

  private get(id: string): Stored {
    const s = this.items.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Homework not found.');
    return s;
  }

  private sec(id: string) {
    return SECTIONS.find((s) => s.id === id)!;
  }

  private students(section: string) {
    return STUDENTS.filter((s) => s.section_id === section);
  }

  private summary(s: Stored): HomeworkSummary {
    const sec = this.sec(s.section_id);
    return {
      id: s.id,
      branch_id: 'b-main',
      section_id: s.section_id,
      section_name: sec.name,
      class_name: sec.class_name,
      subject_id: s.subject_id,
      subject_name: SUBJECTS.find((j) => j.id === s.subject_id)!.name,
      title: s.title,
      assigned_on: s.assigned_on,
      due_at: s.due_at,
      max_marks: s.max_marks,
      allow_late: s.allow_late,
      status: s.status,
      published_at: s.published_at,
      attachment_count: s.attachments.length,
      student_count: this.students(s.section_id).length,
      submitted_count: s.subs.length,
      graded_count: s.subs.filter((x) => x.status === 'graded').length,
    };
  }

  private detail(s: Stored): Homework {
    const x = this.summary(s);
    return {
      ...x,
      branch_name: 'Main Campus',
      academic_year_id: 'y-current',
      description: s.description,
      attachments: this.pick(s.attachments),
      created_by_name: 'Sana Malik',
      created_at: s.created_at,
      can_edit: true,
    };
  }

  private pick(ids: string[]): Attachment[] {
    return ids.map((id) => this.files.get(id)).filter((f): f is Attachment => !!f);
  }

  list(f: HomeworkFilter): { data: HomeworkSummary[]; meta: { has_more: boolean } } {
    const data = this.items
      .filter(
        (s) =>
          (!f.section_id || s.section_id === f.section_id) &&
          (!f.subject_id || s.subject_id === f.subject_id) &&
          (!f.status || s.status === f.status),
      )
      .sort((a, b) => b.due_at.localeCompare(a.due_at))
      .map((s) => this.summary(s));
    return { data, meta: { has_more: false } };
  }

  homework(id: string): Homework {
    return this.detail(this.get(id));
  }

  private check(input: HomeworkInput): void {
    if (!input.title.trim()) throw invalid('title', 'Enter a title.');
    if (
      !this.targets().some(
        (t) => t.section_id === input.section_id && t.subject_id === input.subject_id,
      )
    )
      throw invalid('subject_id', 'This subject isn’t taught in the section’s class.');
    const assigned = input.assigned_on ?? isoDay(new Date());
    if (new Date(input.due_at).getTime() <= new Date(`${assigned}T00:00:00`).getTime())
      throw invalid('due_at', 'The due time must be after the day it is set.');
  }

  save(id: string | null, input: HomeworkInput): Homework {
    this.check(input);
    if (!id) {
      const s: Stored = {
        id: nid('hw'),
        section_id: input.section_id,
        subject_id: input.subject_id,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        assigned_on: input.assigned_on ?? isoDay(new Date()),
        due_at: input.due_at,
        max_marks: input.max_marks ?? null,
        allow_late: input.allow_late,
        status: input.publish ? 'published' : 'draft',
        published_at: input.publish ? new Date().toISOString() : null,
        attachments: [...input.attachments],
        created_at: new Date().toISOString(),
        subs: [],
      };
      this.items.push(s);
      return this.detail(s);
    }
    const s = this.get(id);
    if (
      s.status === 'published' &&
      (s.section_id !== input.section_id || s.subject_id !== input.subject_id)
    )
      throw fail(
        409,
        'published_locked',
        'The section and subject can’t change once homework is published.',
      );
    Object.assign(s, {
      section_id: input.section_id,
      subject_id: input.subject_id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assigned_on: input.assigned_on ?? s.assigned_on,
      due_at: input.due_at,
      max_marks: input.max_marks ?? null,
      allow_late: input.allow_late,
      attachments: [...input.attachments],
    });
    if (input.publish && s.status === 'draft') {
      s.status = 'published';
      s.published_at = new Date().toISOString();
    }
    return this.detail(s);
  }

  publish(id: string): Homework {
    const s = this.get(id);
    if (s.status !== 'draft')
      throw fail(409, 'already_published', 'This homework is already published.');
    s.status = 'published';
    s.published_at = new Date().toISOString();
    return this.detail(s);
  }

  remove(id: string): void {
    const s = this.get(id);
    if (s.subs.length)
      throw fail(
        409,
        'has_submissions',
        'Work has been handed in for this homework; it can’t be deleted.',
      );
    this.items = this.items.filter((x) => x !== s);
  }

  private entry(s: Stored, studentId: string): RosterEntry {
    const st = STUDENTS.find((x) => x.id === studentId)!;
    const sub = s.subs.find((x) => x.student_id === studentId);
    const base = {
      student_id: st.id,
      admission_no: st.admission_no,
      full_name: st.full_name,
      roll_no: st.roll_no,
    };
    if (!sub)
      return {
        ...base,
        status: Date.now() > Date.parse(s.due_at) ? 'missing' : 'pending',
        submitted_at: null,
        late: false,
        content: null,
        attachments: [],
        marks: null,
        feedback: null,
        graded_at: null,
        graded_by_name: '',
      };
    return {
      ...base,
      status: sub.status,
      submitted_at: sub.submitted_at,
      late: sub.late,
      content: sub.content,
      attachments: this.pick(sub.attachments),
      marks: sub.marks,
      feedback: sub.feedback,
      graded_at: sub.graded_at,
      graded_by_name: sub.graded_at ? 'Sana Malik' : '',
    };
  }

  roster(id: string): RosterEntry[] {
    const s = this.get(id);
    return this.students(s.section_id).map((st) => this.entry(s, st.id));
  }

  private handIn(s: Stored, studentId: string, content: string | null, files: string[]): void {
    const now = new Date();
    const late = now.getTime() > Date.parse(s.due_at);
    const sub: Sub = {
      student_id: studentId,
      status: late ? 'late' : 'submitted',
      submitted_at: now.toISOString(),
      late,
      content,
      attachments: files,
      marks: null,
      feedback: null,
      graded_at: null,
    };
    s.subs = [...s.subs.filter((x) => x.student_id !== studentId), sub];
  }

  review(id: string, studentId: string, input: ReviewInput): RosterEntry {
    const s = this.get(id);
    if (s.status !== 'published') throw fail(422, 'not_published', 'Publish the homework first.');
    let sub = s.subs.find((x) => x.student_id === studentId);
    if (!sub && !this.students(s.section_id).some((x) => x.id === studentId))
      throw fail(404, 'not_found', 'Student not found.');
    switch (input.action) {
      case 'receive':
        if (sub) throw fail(409, 'already_submitted', 'This student’s work is already recorded.');
        this.handIn(s, studentId, null, []);
        break;
      case 'grade': {
        if (s.max_marks === null && input.marks !== undefined)
          throw invalid('marks', 'This homework isn’t marked; leave marks empty.');
        if (
          s.max_marks !== null &&
          (input.marks === undefined || input.marks < 0 || input.marks > s.max_marks)
        )
          throw invalid('marks', 'Marks must be between 0 and the maximum.');
        if (!sub) this.handIn(s, studentId, null, []);
        sub = s.subs.find((x) => x.student_id === studentId)!;
        Object.assign(sub, {
          status: 'graded',
          marks: input.marks ?? null,
          feedback: input.feedback?.trim() || null,
          graded_at: new Date().toISOString(),
        });
        break;
      }
      case 'return':
        if (!sub) throw fail(422, 'not_submitted', 'Nothing has been handed in yet.');
        if (!input.feedback?.trim()) throw invalid('feedback', 'Say what needs to change.');
        Object.assign(sub, {
          status: 'returned',
          marks: null,
          feedback: input.feedback.trim(),
          graded_at: new Date().toISOString(),
        });
        break;
    }
    return this.entry(s, studentId);
  }

  fileLink(id: string, fileId: string): FileLink {
    const s = this.get(id);
    const ok = s.attachments.includes(fileId) || s.subs.some((x) => x.attachments.includes(fileId));
    if (!ok) throw fail(404, 'not_found', 'File not found.');
    return {
      file_name: this.files.get(fileId)!.file_name,
      url: '',
      expires_at: new Date().toISOString(),
    };
  }

  // ---- families ----

  children(): Child[] {
    return MY_CHILDREN.map((id) => {
      const st = STUDENTS.find((s) => s.id === id)!;
      const sec = this.sec(st.section_id);
      return {
        student_id: st.id,
        full_name: st.full_name,
        section_id: sec.id,
        section_name: sec.name,
        class_name: sec.class_name,
      };
    });
  }

  private child(studentId: string) {
    if (!MY_CHILDREN.includes(studentId)) throw fail(404, 'not_found', 'Student not found.');
    return STUDENTS.find((s) => s.id === studentId)!;
  }

  private mine(id: string, studentId: string): Stored {
    const st = this.child(studentId);
    const s = this.items.find((x) => x.id === id && x.status === 'published');
    if (!s || (s.section_id !== st.section_id && !s.subs.some((x) => x.student_id === studentId)))
      throw fail(404, 'not_found', 'Homework not found.');
    return s;
  }

  myList(studentId: string): { data: MyHomeworkSummary[]; meta: { has_more: boolean } } {
    const st = this.child(studentId);
    const data = this.items
      .filter((s) => s.status === 'published' && s.section_id === st.section_id)
      .sort((a, b) => b.due_at.localeCompare(a.due_at))
      .map((s) => {
        const e = this.entry(s, studentId);
        return {
          id: s.id,
          subject_id: s.subject_id,
          subject_name: SUBJECTS.find((j) => j.id === s.subject_id)!.name,
          title: s.title,
          assigned_on: s.assigned_on,
          due_at: s.due_at,
          max_marks: s.max_marks,
          allow_late: s.allow_late,
          attachment_count: s.attachments.length,
          status: e.status,
          submitted_at: e.submitted_at,
          marks: e.marks,
        };
      });
    return { data, meta: { has_more: false } };
  }

  private canSubmit(s: Stored, studentId: string): string | null {
    const sub = s.subs.find((x) => x.student_id === studentId);
    if (sub?.status === 'graded') return 'already_graded';
    if (sub?.status === 'returned') return null;
    if (Date.now() > Date.parse(s.due_at) && !s.allow_late) return 'past_due';
    return null;
  }

  my(id: string, studentId: string): MyHomework {
    const s = this.mine(id, studentId);
    const d = this.detail(s);
    return {
      id: s.id,
      subject_name: d.subject_name,
      section_name: d.section_name,
      class_name: d.class_name,
      title: s.title,
      description: s.description,
      assigned_on: s.assigned_on,
      due_at: s.due_at,
      max_marks: s.max_marks,
      allow_late: s.allow_late,
      attachments: d.attachments,
      submission: this.entry(s, studentId),
      can_submit: this.canSubmit(s, studentId) === null,
    };
  }

  /** Checks the child may hand work in now (before an upload starts). */
  checkOpen(id: string, studentId: string): void {
    const s = this.mine(id, studentId);
    const why = this.canSubmit(s, studentId);
    if (why === 'already_graded')
      throw fail(409, why, 'This work has been graded; it can’t be changed now.');
    if (why) throw fail(422, why, 'The due time has passed and late work isn’t accepted.');
  }

  submit(id: string, input: SubmitInput): MyHomework {
    const content = input.content?.trim() || null;
    if (!content && !input.attachments.length)
      throw invalid('content', 'Write an answer or attach a file.');
    this.checkOpen(id, input.student_id);
    this.handIn(this.get(id), input.student_id, content, [...input.attachments]);
    return this.my(id, input.student_id);
  }

  myFileLink(id: string, studentId: string, fileId: string): FileLink {
    const s = this.mine(id, studentId);
    const sub = s.subs.find((x) => x.student_id === studentId);
    if (!s.attachments.includes(fileId) && !sub?.attachments.includes(fileId))
      throw fail(404, 'not_found', 'File not found.');
    return {
      file_name: this.files.get(fileId)!.file_name,
      url: '',
      expires_at: new Date().toISOString(),
    };
  }
}
