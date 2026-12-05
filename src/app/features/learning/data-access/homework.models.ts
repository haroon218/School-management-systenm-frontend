/** Homework (M11 3.10, D056). Staff set and grade it; families hand work in through the guardian portal. */

export type HomeworkStatus = 'draft' | 'published';
export type WorkStatus = 'pending' | 'missing' | 'submitted' | 'late' | 'graded' | 'returned';

export interface Attachment {
  id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

export interface Target {
  section_id: string;
  section_name: string;
  class_id: string;
  class_name: string;
  branch_id: string;
  subject_id: string;
  subject_name: string;
}

export interface HomeworkSummary {
  id: string;
  branch_id: string;
  section_id: string;
  section_name: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  title: string;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  status: HomeworkStatus;
  published_at: string | null;
  attachment_count: number;
  student_count: number;
  submitted_count: number;
  graded_count: number;
}

export interface Homework {
  id: string;
  branch_id: string;
  branch_name: string;
  academic_year_id: string;
  section_id: string;
  section_name: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description: string | null;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  status: HomeworkStatus;
  published_at: string | null;
  attachments: Attachment[];
  created_by_name: string;
  submitted_count: number;
  graded_count: number;
  created_at: string;
  can_edit: boolean;
}

export interface HomeworkInput {
  section_id: string;
  subject_id: string;
  title: string;
  description?: string;
  assigned_on?: string;
  due_at: string;
  max_marks?: number;
  allow_late: boolean;
  attachments: string[];
  publish?: boolean;
}

export interface HomeworkFilter {
  section_id?: string;
  subject_id?: string;
  status?: HomeworkStatus;
  cursor?: string;
  limit?: number;
}

export interface RosterEntry {
  student_id: string;
  admission_no?: string;
  full_name?: string;
  roll_no?: string;
  status: WorkStatus;
  submitted_at: string | null;
  late: boolean;
  content: string | null;
  attachments: Attachment[];
  marks: number | null;
  feedback: string | null;
  graded_at: string | null;
  graded_by_name?: string;
}

export interface ReviewInput {
  action: 'receive' | 'grade' | 'return';
  marks?: number;
  feedback?: string;
}

export interface Child {
  student_id: string;
  full_name: string;
  section_id: string | null;
  section_name: string | null;
  class_name: string | null;
}

export interface MyHomeworkSummary {
  id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  attachment_count: number;
  status: WorkStatus;
  submitted_at: string | null;
  marks: number | null;
}

export interface MyHomework {
  id: string;
  subject_name: string;
  section_name: string;
  class_name: string;
  title: string;
  description: string | null;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  attachments: Attachment[];
  submission: RosterEntry;
  can_submit: boolean;
}

export interface SubmitInput {
  student_id: string;
  content?: string;
  attachments: string[];
}

export interface UploadTicket {
  file_id: string;
  file_name: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  expires_at: string;
}

export interface FileLink {
  file_name: string;
  url: string;
  expires_at: string;
}

export const WORK_STATUS: Record<
  WorkStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  pending: { label: 'Not yet in', tone: 'neutral' },
  missing: { label: 'Missing', tone: 'danger' },
  submitted: { label: 'Handed in', tone: 'info' },
  late: { label: 'Handed in late', tone: 'warning' },
  graded: { label: 'Graded', tone: 'success' },
  returned: { label: 'Returned', tone: 'warning' },
};

export const HOMEWORK_ERRORS: Record<string, string> = {
  not_your_class: 'You can only set homework for the sections and subjects you teach.',
  year_closed: 'This academic year is closed.',
  not_published: 'Publish the homework first.',
  already_published: 'This homework is already published.',
  has_submissions: 'Work has been handed in for this homework; it can’t be deleted.',
  already_submitted: 'This student’s work is already recorded.',
  not_submitted: 'Nothing has been handed in yet.',
  already_graded: 'This work has been graded; it can’t be changed now.',
  past_due: 'The due time has passed and late work isn’t accepted.',
  published_locked: 'The section and subject can’t change once homework is published.',
};

/** Groups targets into sections with their subjects, for the form's two selects. */
export function sectionsOf(
  targets: Target[],
): { id: string; label: string; subjects: { id: string; name: string }[] }[] {
  const out = new Map<
    string,
    { id: string; label: string; subjects: { id: string; name: string }[] }
  >();
  for (const t of targets) {
    let s = out.get(t.section_id);
    if (!s) {
      s = { id: t.section_id, label: `${t.class_name} ${t.section_name}`, subjects: [] };
      out.set(t.section_id, s);
    }
    s.subjects.push({ id: t.subject_id, name: t.subject_name });
  }
  return [...out.values()];
}

/** Local date + time inputs → an RFC 3339 instant (the browser's zone stands in for the school's). */
export function toDueAt(date: string, time: string): string {
  const [h, m] = (time || '23:59').split(':').map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/** Splits an instant into local date and HH:mm for the form. */
export function fromDueAt(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Marks entered for grading: whole numbers from 0 to the maximum. */
export function checkMarks(text: string, max: number | null): { value?: number; error?: string } {
  if (max === null) return {};
  const t = text.trim();
  if (!/^\d{1,4}$/.test(t)) return { error: 'Enter whole marks.' };
  const v = Number(t);
  if (v > max) return { error: `Marks can’t be more than ${max}.` };
  return { value: v };
}
