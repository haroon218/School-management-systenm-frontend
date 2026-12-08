/** Admit cards (E4, D097). */

export interface AdmitStudent {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  seat_no: number;
  seat_room: string;
  has_photo: boolean;
  overdue_minor: number;
  held: boolean;
  released: boolean;
  released_reason: string;
}

export interface AdmitCards {
  instructions: string;
  block_defaulters: boolean;
  ready: boolean;
  editable: boolean;
  held: number;
  students: AdmitStudent[];
}

export interface AdmitFilter {
  class_id?: string;
  section_id?: string;
}

export interface AdmitVerification {
  school_name: string;
  branch_name: string;
  exam_name: string;
  start_date: string | null;
  end_date: string | null;
  student_name: string;
  roll_no: string;
  class_name: string;
  seat_no: number;
  seat_room: string;
  status: 'valid';
}

/** Printed when an exam has no instructions of its own (same as the API). */
export const DEFAULT_ADMIT_INSTRUCTIONS = [
  'Bring this card to every paper; it may be checked at the door.',
  'Be seated 15 minutes before the paper starts.',
  'Mobile phones, smart watches and notes are not allowed in the exam room.',
  'Bring your own pens, pencils, ruler and calculator where allowed.',
].join('\n');

export const ADMIT_ERRORS: Record<string, string> = {
  admit_draft: 'Schedule the exam before printing admit cards.',
  admit_none: 'Every card here is held for overdue fees; release some first.',
  admit_card_held: 'The admit card is held until overdue fees are paid.',
  pdf_unavailable: 'PDF downloads aren’t set up on this server.',
};

export type AdmitView = 'all' | 'held' | 'released' | 'unseated' | 'no_photo';

/** The rows a view shows, and how many each view has. */
export function admitView(list: AdmitStudent[], view: AdmitView): AdmitStudent[] {
  switch (view) {
    case 'held':
      return list.filter((s) => s.held);
    case 'released':
      return list.filter((s) => s.released);
    case 'unseated':
      return list.filter((s) => !s.seat_no);
    case 'no_photo':
      return list.filter((s) => !s.has_photo);
    default:
      return list;
  }
}

export function admitCounts(list: AdmitStudent[]): Record<AdmitView, number> {
  return {
    all: list.length,
    held: list.filter((s) => s.held).length,
    released: list.filter((s) => s.released).length,
    unseated: list.filter((s) => !s.seat_no).length,
    no_photo: list.filter((s) => !s.has_photo).length,
  };
}

/** Class and section groups for the print picker, in list order. */
export function admitGroups(
  list: AdmitStudent[],
): {
  class_id: string;
  class_name: string;
  sections: { id: string; name: string; count: number }[];
}[] {
  const out: ReturnType<typeof admitGroups> = [];
  for (const s of list) {
    let c = out.find((x) => x.class_id === s.class_id);
    if (!c) out.push((c = { class_id: s.class_id, class_name: s.class_name, sections: [] }));
    let sec = c.sections.find((x) => x.id === s.section_id);
    if (!sec) c.sections.push((sec = { id: s.section_id, name: s.section_name, count: 0 }));
    sec.count++;
  }
  return out;
}

/** Applies a release or hold locally (the API recomputes on reload). */
export function applyRelease(
  cards: AdmitCards,
  ids: string[],
  release: boolean,
  reason: string,
): AdmitCards {
  const set = new Set(ids);
  const students = cards.students.map((s) =>
    set.has(s.enrollment_id)
      ? {
          ...s,
          released: release,
          released_reason: release ? reason : '',
          held: cards.block_defaulters && s.overdue_minor > 0 && !release,
        }
      : s,
  );
  return { ...cards, students, held: students.filter((s) => s.held).length };
}
