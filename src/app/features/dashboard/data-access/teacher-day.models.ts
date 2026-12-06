/** `GET /dashboard/teacher` — the signed-in teacher's day (API 5.3, D078). */
export interface TeacherLesson {
  slot_id: string;
  period_id: string;
  period_name: string;
  start_time: string; // HH:MM
  end_time: string;
  section_id: string;
  class_name: string;
  section_name: string;
  subject_name: string;
  subject_color: string | null;
  room_name: string;
  /** The teacher covers someone else's lesson. */
  covering: boolean;
  /** Someone else covers this teacher's lesson today. */
  covered_by: string | null;
  register_taken: boolean;
}

export interface TeacherRegister {
  section_id: string;
  class_name: string;
  section_name: string;
  students: number;
  taken: boolean;
  absent: number;
}

export interface TeacherMarkSheet {
  exam_id: string;
  exam_name: string;
  paper_id: string;
  paper_date: string | null;
  section_id: string;
  class_name: string;
  section_name: string;
  subject_name: string;
  students: number;
  entered: number;
  returned_reason: string | null;
}

export interface TeacherHomework {
  id: string;
  title: string;
  due_at: string;
  section_name: string;
  class_name: string;
  subject_name: string;
  waiting: number;
}

export interface TeacherDay {
  as_of: string;
  employee: { id: string; full_name: string; branch_id: string } | null;
  school_open: boolean;
  lessons: TeacherLesson[];
  registers: TeacherRegister[];
  mark_sheets: TeacherMarkSheet[];
  homework: TeacherHomework[];
  homework_to_check: number;
  pending: number;
}

export type LessonState = 'done' | 'now' | 'next' | 'later';

/** Where each lesson stands against the clock ("HH:MM"): the first one not finished yet is now or next. */
export function lessonStates(lessons: TeacherLesson[], now: string): LessonState[] {
  let seenNext = false;
  return lessons.map((l) => {
    if (l.end_time <= now) return 'done';
    if (l.start_time <= now) {
      seenNext = true;
      return 'now';
    }
    if (!seenNext) {
      seenNext = true;
      return 'next';
    }
    return 'later';
  });
}

/** "HH:MM" of a date in local time. */
export function clockOf(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Lessons the teacher actually teaches today (not handed to a cover teacher). */
export function teaching(lessons: TeacherLesson[]): TeacherLesson[] {
  return lessons.filter((l) => !l.covered_by);
}
