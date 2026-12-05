import type { BadgeTone } from '../../../shared/ui/badge/badge';
import { addDays, toDate } from '../../../shared/ui/date-picker/date-utils';

/** Syllabus and lesson plans (M11, D058). */

export type PlanStatus = 'planned' | 'done' | 'skipped';
export type UnitStatus = 'not_started' | 'planned' | 'in_progress' | 'covered';

export interface SyllabusUnit {
  id: string;
  parent_id: string | null;
  title: string;
  sort: number;
  planned_periods: number | null;
  plan_count: number;
  done_periods: number;
  last_done: string | null;
  status?: UnitStatus;
  topics: SyllabusUnit[];
}

export interface Syllabus {
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  academic_year_id: string;
  section_id: string | null;
  editable: boolean;
  units: SyllabusUnit[];
  topic_count: number;
  covered_count: number;
  planned_periods: number;
  done_periods: number;
  percent: number;
}

export interface Coverage {
  section_id: string;
  section_name: string;
  class_id: string;
  class_name: string;
  branch_id: string;
  subject_id: string;
  subject_name: string;
  topics: number;
  covered: number;
  percent: number;
  planned_periods: number;
  done_periods: number;
  overdue: number;
  upcoming: number;
  last_done: string | null;
}

export interface LessonPlanSummary {
  id: string;
  branch_id: string;
  section_id: string;
  section_name: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  syllabus_unit_id: string | null;
  unit_title: string;
  planned_date: string;
  periods: number;
  title: string;
  status: PlanStatus;
  completed_at: string | null;
  overdue: boolean;
}

export interface LessonPlan extends LessonPlanSummary {
  class_id: string;
  parent_unit_title: string;
  objectives: string | null;
  content: string | null;
  resources: string | null;
  reflection: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  editable: boolean;
}

export interface LessonPlanInput {
  section_id: string;
  subject_id: string;
  syllabus_unit_id?: string;
  planned_date: string;
  periods: number;
  title: string;
  objectives?: string;
  content?: string;
  resources?: string;
}

export interface PlanFilter {
  section_id?: string;
  subject_id?: string;
  status?: PlanStatus;
  from?: string;
  to?: string;
  mine?: boolean;
}

export interface UnitInput {
  class_id: string;
  subject_id: string;
  parent_id?: string;
  title: string;
  planned_periods?: number | null;
}

export const PLAN_STATUS: Record<PlanStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Planned', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  skipped: { label: 'Skipped', tone: 'neutral' },
};

export const UNIT_STATUS: Record<UnitStatus, { label: string; tone: BadgeTone }> = {
  not_started: { label: 'Not started', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  covered: { label: 'Covered', tone: 'success' },
};

export const PLAN_ERRORS: Record<string, string> = {
  not_your_class: 'You can only plan lessons for the classes and subjects you teach.',
  year_closed: 'This academic year is closed.',
  too_deep: 'Topics can’t have topics of their own.',
  unit_in_use: 'Lesson plans point at this unit or its topics; move them first.',
  plan_done: 'This lesson is marked done; mark it planned again before deleting it.',
  future_lesson: 'A lesson can’t be marked done before its date.',
  syllabus_not_empty: 'This class subject already has a syllabus this year.',
  nothing_to_copy: 'No earlier year has a syllabus for this class subject.',
  range_too_long: 'Ask for at most 186 days at a time.',
};

/** Monday of the week containing the ISO date. */
export function weekStart(iso: string): string {
  const day = toDate(iso).getDay(); // 0 = Sunday
  return addDays(iso, day === 0 ? -6 : 1 - day);
}

/** Plans grouped by date, in date order (input is already sorted). */
export function byDate<T extends { planned_date: string }>(
  plans: T[],
): { date: string; plans: T[] }[] {
  const out: { date: string; plans: T[] }[] = [];
  for (const p of plans) {
    const last = out[out.length - 1];
    if (last?.date === p.planned_date) last.plans.push(p);
    else out.push({ date: p.planned_date, plans: [p] });
  }
  return out;
}

/** Units and topics as a flat list for a select: units, then their topics indented. */
export function unitOptions(units: SyllabusUnit[]): { id: string; label: string }[] {
  return units.flatMap((u) => [
    { id: u.id, label: u.title },
    ...u.topics.map((t) => ({ id: t.id, label: `— ${t.title}` })),
  ]);
}

/**
 * Coverage of a syllabus for one section (mirrors the API): a topic is covered once a lesson on it is done; a unit
 * with topics is covered when all are. Planned periods of a unit default to the sum of its topics'.
 */
export function coverageOf(units: SyllabusUnit[]): {
  topics: number;
  covered: number;
  planned: number;
  done: number;
  percent: number;
} {
  let topics = 0,
    covered = 0,
    planned = 0,
    done = 0;
  for (const u of units) {
    done += u.done_periods;
    if (!u.topics.length) {
      topics++;
      if (u.done_periods > 0) covered++;
      planned += u.planned_periods ?? 0;
      continue;
    }
    let sum = 0;
    for (const t of u.topics) {
      topics++;
      done += t.done_periods;
      if (t.done_periods > 0) covered++;
      sum += t.planned_periods ?? 0;
    }
    planned += u.planned_periods ?? sum;
  }
  return {
    topics,
    covered,
    planned,
    done,
    percent: topics ? Math.floor((covered * 100) / topics) : 0,
  };
}

/** Status of a unit from its own and its topics' figures (mirrors the API). */
export function unitStatus(u: SyllabusUnit, plannedCount: (id: string) => number): UnitStatus {
  const leaf = (x: SyllabusUnit): UnitStatus =>
    x.done_periods > 0 ? 'covered' : plannedCount(x.id) > 0 ? 'planned' : 'not_started';
  if (!u.topics.length) return leaf(u);
  const st = u.topics.map(leaf);
  if (st.every((s) => s === 'covered')) return 'covered';
  if (st.includes('covered') || u.done_periods > 0) return 'in_progress';
  if (st.includes('planned') || plannedCount(u.id) > 0) return 'planned';
  return 'not_started';
}
