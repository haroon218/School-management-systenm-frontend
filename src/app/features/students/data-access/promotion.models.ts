/** Year-end promotion wizard (M04, backend D041). */

export type PromoAction = 'promote' | 'detain' | 'graduate' | 'leave';

export interface PromoYear {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string;
}

export interface PromoClass {
  id: string;
  name: string;
  next_class_id: string | null;
  active: number;
  placed: number;
  done: number;
}

export interface PromoSection {
  id: string;
  class_id: string;
  name: string;
  capacity: number | null;
  enrolled: number;
}

export interface PromoOverview {
  from_year: PromoYear;
  to_year: PromoYear;
  classes: PromoClass[];
  sections: PromoSection[];
}

export interface PromoStudent {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  section_id: string | null;
  section_name: string;
  roll_no: string;
  placed_in: string;
  already_placed: boolean;
}

export interface PromoItem {
  enrollment_id: string;
  action: PromoAction;
  class_id?: string | null;
  section_id?: string | null;
}

export interface PromoRequest {
  from_year_id: string;
  to_year_id: string;
  leave_reason?: string | null;
  items: PromoItem[];
}

export interface PromoResult {
  promoted: number;
  detained: number;
  graduated: number;
  left: number;
}

/** An exam-based suggestion (from `/exams/aggregations/{id}/promotion`). */
export interface PromoSuggestion {
  enrollment_id: string;
  result: string;
  suggestion: 'promote' | 'graduate' | 'detain' | 'review';
  reason: string;
}

export interface AggregationOption {
  id: string;
  name: string;
  status: string;
}

/** One row's decision in the wizard. */
export interface Decision {
  action: PromoAction;
  sectionId: string | null;
}

export const ACTION_LABEL: Record<PromoAction, string> = {
  promote: 'Promote',
  detain: 'Detain',
  graduate: 'Graduate',
  leave: 'Leaves school',
};

/** The default decision: promote to the next class, or graduate from the last one. */
export function defaultAction(cls: PromoClass): PromoAction {
  return cls.next_class_id ? 'promote' : 'graduate';
}

/** The class a decision places the student in (null when they leave the school). */
export function targetClass(cls: PromoClass, action: PromoAction): string | null {
  if (action === 'promote') return cls.next_class_id;
  if (action === 'detain') return cls.id;
  return null;
}

/** Maps an exam suggestion to a decision for a class ("review" keeps the default). */
export function fromSuggestion(cls: PromoClass, s: PromoSuggestion['suggestion']): PromoAction {
  return s === 'detain' ? 'detain' : defaultAction(cls);
}

/** Builds the request items for the rows not already placed in the to-year. */
export function buildItems(
  cls: PromoClass,
  rows: PromoStudent[],
  decisions: Record<string, Decision>,
): PromoItem[] {
  return rows
    .filter((r) => !r.already_placed && decisions[r.enrollment_id])
    .map((r) => {
      const d = decisions[r.enrollment_id];
      const klass = targetClass(cls, d.action);
      return {
        enrollment_id: r.enrollment_id,
        action: d.action,
        ...(klass ? { class_id: klass, section_id: d.sectionId } : {}),
      };
    });
}

/** Counts per action, for the summary line. */
export function tally(items: PromoItem[]): Record<PromoAction, number> {
  const out: Record<PromoAction, number> = { promote: 0, detain: 0, graduate: 0, leave: 0 };
  for (const i of items) out[i.action]++;
  return out;
}

/** Seats a batch would take per to-year section, to warn before the server refuses. */
export function overfull(sections: PromoSection[], items: PromoItem[]): PromoSection[] {
  const add = new Map<string, number>();
  for (const i of items) if (i.section_id) add.set(i.section_id, (add.get(i.section_id) ?? 0) + 1);
  return sections.filter(
    (s) => s.capacity != null && add.has(s.id) && s.enrolled + add.get(s.id)! > s.capacity,
  );
}
