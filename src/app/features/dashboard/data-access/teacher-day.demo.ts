import type { TeacherDay } from './teacher-day.models';

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** A believable teaching day for demo mode, anchored on today. */
export function demoTeacherDay(now = new Date()): TeacherDay {
  const today = iso(now);
  const lesson = (
    n: number,
    start: string,
    end: string,
    cls: string,
    sec: string,
    subject: string,
    color: string,
    room: string,
    extra: Partial<TeacherDay['lessons'][number]> = {},
  ): TeacherDay['lessons'][number] => ({
    slot_id: `demo-slot-${n}`,
    period_id: `demo-period-${n}`,
    period_name: `Period ${n}`,
    start_time: start,
    end_time: end,
    section_id: `demo-sec-${cls}${sec}`,
    class_name: `Grade ${cls}`,
    section_name: sec,
    subject_name: subject,
    subject_color: color,
    room_name: room,
    covering: false,
    covered_by: null,
    register_taken: false,
    ...extra,
  });
  const due = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();
  return {
    as_of: today,
    employee: { id: 'demo-emp', full_name: 'Sana Malik', branch_id: 'demo-branch' },
    school_open: true,
    lessons: [
      lesson(1, '08:00', '08:40', '7', 'A', 'Mathematics', '#6366f1', 'Room 12', {
        register_taken: true,
      }),
      lesson(2, '08:40', '09:20', '8', 'B', 'Mathematics', '#6366f1', 'Room 14', {
        register_taken: true,
      }),
      lesson(4, '10:20', '11:00', '6', 'A', 'Science', '#10b981', 'Lab 1', {
        covering: true,
      }),
      lesson(5, '11:00', '11:40', '7', 'B', 'Mathematics', '#6366f1', 'Room 13'),
      lesson(7, '12:40', '13:20', '8', 'A', 'Mathematics', '#6366f1', 'Room 15', {
        covered_by: 'Bilal Hussain',
      }),
    ],
    registers: [
      {
        section_id: 'demo-sec-7A',
        class_name: 'Grade 7',
        section_name: 'A',
        students: 32,
        taken: true,
        absent: 2,
      },
      {
        section_id: 'demo-sec-7B',
        class_name: 'Grade 7',
        section_name: 'B',
        students: 30,
        taken: false,
        absent: 0,
      },
    ],
    mark_sheets: [
      {
        exam_id: 'demo-exam',
        exam_name: 'Mid-term',
        paper_id: 'demo-paper-7',
        paper_date: today,
        section_id: 'demo-sec-7A',
        class_name: 'Grade 7',
        section_name: 'A',
        subject_name: 'Mathematics',
        students: 32,
        entered: 21,
        returned_reason: null,
      },
      {
        exam_id: 'demo-exam',
        exam_name: 'Mid-term',
        paper_id: 'demo-paper-8',
        paper_date: today,
        section_id: 'demo-sec-8B',
        class_name: 'Grade 8',
        section_name: 'B',
        subject_name: 'Mathematics',
        students: 29,
        entered: 29,
        returned_reason: 'Check the marks of roll numbers 4 and 17.',
      },
    ],
    homework: [
      {
        id: 'demo-hw-1',
        title: 'Fractions worksheet',
        due_at: due(-1),
        section_name: 'A',
        class_name: 'Grade 7',
        subject_name: 'Mathematics',
        waiting: 18,
      },
      {
        id: 'demo-hw-2',
        title: 'Algebra: simplify the expressions',
        due_at: due(1),
        section_name: 'B',
        class_name: 'Grade 8',
        subject_name: 'Mathematics',
        waiting: 6,
      },
    ],
    homework_to_check: 24,
    pending: 5,
  };
}
