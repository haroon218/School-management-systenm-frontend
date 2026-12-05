import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { SECTIONS, SUBJECTS, demoTargets, fail, invalid } from './homework.demo';
import type { Target } from './homework.models';
import {
  coverageOf,
  unitStatus,
  type Coverage,
  type LessonPlan,
  type LessonPlanInput,
  type LessonPlanSummary,
  type PlanFilter,
  type PlanStatus,
  type Syllabus,
  type SyllabusUnit,
  type UnitInput,
} from './plans.models';

interface StoredUnit {
  id: string;
  class_id: string;
  subject_id: string;
  parent_id: string | null;
  title: string;
  sort: number;
  planned_periods: number | null;
}

type StoredPlan = Omit<LessonPlan, 'overdue' | 'editable' | 'unit_title' | 'parent_unit_title'>;

let seq = 0;
const nid = (p: string) => `${p}-l${++seq}`;

/** In-memory syllabus and lesson plans for demo mode (mirrors D058). */
export class PlansDemoBackend {
  private units: StoredUnit[] = [];
  private plans: StoredPlan[] = [];

  constructor() {
    const unit = (title: string, periods: number | null, parent?: string, subject = 'sub-math') => {
      const siblings = this.units.filter(
        (u) =>
          u.class_id === 'cls-5' && u.subject_id === subject && u.parent_id === (parent ?? null),
      );
      const u: StoredUnit = {
        id: nid('unit'),
        class_id: 'cls-5',
        subject_id: subject,
        parent_id: parent ?? null,
        title,
        sort: siblings.length,
        planned_periods: periods,
      };
      this.units.push(u);
      return u.id;
    };
    const numbers = unit('Numbers', null);
    const counting = unit('Counting to 1000', 4, numbers);
    const place = unit('Place value', 3, numbers);
    const fractions = unit('Fractions', null);
    const halves = unit('Halves and quarters', 3, fractions);
    unit('Equivalent fractions', 4, fractions);
    unit('Shapes and space', 6);
    unit('Phonics', 5, undefined, 'sub-eng');

    const today = todayIso();
    const plan = (
      date: number,
      title: string,
      unitId: string | null,
      status: PlanStatus = 'planned',
      extra: Partial<StoredPlan> = {},
    ) =>
      this.plans.push(
        this.stored(
          {
            section_id: 'sec-5a',
            subject_id: 'sub-math',
            syllabus_unit_id: unitId ?? undefined,
            planned_date: addDays(today, date),
            periods: 1,
            title,
            objectives: 'Pupils can explain the idea in their own words.',
          },
          {
            status,
            completed_at: status === 'done' ? new Date().toISOString() : null,
            ...extra,
          },
        ),
      );
    plan(-6, 'Counting in hundreds', counting, 'done', {
      periods: 2,
      reflection: 'Most of the class counted confidently.',
    });
    plan(-4, 'Hundreds, tens and ones', place, 'done');
    plan(-2, 'Place value games', place, 'planned');
    plan(-1, 'Halving shapes', halves, 'skipped');
    plan(0, 'Halves and quarters of amounts', halves);
    plan(2, 'Equivalent fractions with strips', fractions);
    plan(3, 'Reading comprehension', null, 'planned', {
      subject_id: 'sub-eng',
      title: 'Story time',
    });
  }

  private stored(i: LessonPlanInput, extra: Partial<StoredPlan> = {}): StoredPlan {
    const sec = SECTIONS.find((s) => s.id === i.section_id)!;
    const now = new Date().toISOString();
    return {
      id: nid('plan'),
      branch_id: 'b-main',
      section_id: sec.id,
      section_name: sec.name,
      class_id: sec.class_id,
      class_name: sec.class_name,
      subject_id: i.subject_id,
      subject_name: SUBJECTS.find((j) => j.id === i.subject_id)?.name ?? '',
      syllabus_unit_id: i.syllabus_unit_id ?? null,
      planned_date: i.planned_date,
      periods: i.periods || 1,
      title: i.title,
      objectives: i.objectives ?? null,
      content: i.content ?? null,
      resources: i.resources ?? null,
      status: 'planned',
      completed_at: null,
      reflection: null,
      created_by_name: 'Sana Malik',
      created_at: now,
      updated_at: now,
      ...extra,
    };
  }

  targets(): Target[] {
    return demoTargets();
  }

  // ---- syllabus ----

  private tree(classId: string, subjectId: string, sectionId: string | null): SyllabusUnit[] {
    const own = this.units
      .filter((u) => u.class_id === classId && u.subject_id === subjectId)
      .sort((a, b) => a.sort - b.sort);
    const view = (u: StoredUnit): SyllabusUnit => {
      const mine = this.plans.filter((p) => p.syllabus_unit_id === u.id);
      const done = mine.filter((p) => p.status === 'done' && p.section_id === sectionId);
      const last = done.map((p) => p.planned_date).sort();
      return {
        id: u.id,
        parent_id: u.parent_id,
        title: u.title,
        sort: u.sort,
        planned_periods: u.planned_periods,
        plan_count: mine.length,
        done_periods: done.reduce((n, p) => n + p.periods, 0),
        last_done: last.length ? last[last.length - 1] : null,
        topics: [],
      };
    };
    const units = own.filter((u) => !u.parent_id).map(view);
    for (const u of units) u.topics = own.filter((t) => t.parent_id === u.id).map(view);
    if (sectionId) {
      const planned = (id: string) =>
        this.plans.filter(
          (p) => p.syllabus_unit_id === id && p.section_id === sectionId && p.status === 'planned',
        ).length;
      for (const u of units) {
        for (const t of u.topics) t.status = unitStatus(t, planned);
        u.status = unitStatus(u, planned);
      }
    }
    return units;
  }

  syllabus(classId: string, subjectId: string, sectionId?: string): Syllabus {
    const cls = SECTIONS.find((s) => s.class_id === classId);
    const subject = SUBJECTS.find((j) => j.id === subjectId);
    if (!cls || !subject) throw fail(404, 'not_found', 'Class subject not found.');
    const units = this.tree(classId, subjectId, sectionId ?? null);
    const c = coverageOf(units);
    return {
      class_id: classId,
      class_name: cls.class_name,
      subject_id: subjectId,
      subject_name: subject.name,
      academic_year_id: 'y-2026',
      section_id: sectionId ?? null,
      editable: true,
      units,
      topic_count: c.topics,
      covered_count: sectionId ? c.covered : 0,
      planned_periods: c.planned,
      done_periods: sectionId ? c.done : 0,
      percent: sectionId ? c.percent : 0,
    };
  }

  coverage(f: { class_id?: string; section_id?: string; subject_id?: string }): Coverage[] {
    const today = todayIso();
    return demoTargets()
      .filter(
        (t) =>
          (!f.class_id || t.class_id === f.class_id) &&
          (!f.section_id || t.section_id === f.section_id) &&
          (!f.subject_id || t.subject_id === f.subject_id),
      )
      .map((t) => {
        const c = coverageOf(this.tree(t.class_id, t.subject_id, t.section_id));
        const plans = this.plans.filter(
          (p) => p.section_id === t.section_id && p.subject_id === t.subject_id,
        );
        const done = plans
          .filter((p) => p.status === 'done')
          .map((p) => p.planned_date)
          .sort();
        return {
          section_id: t.section_id,
          section_name: t.section_name,
          class_id: t.class_id,
          class_name: t.class_name,
          branch_id: t.branch_id,
          subject_id: t.subject_id,
          subject_name: t.subject_name,
          topics: c.topics,
          covered: c.covered,
          percent: c.percent,
          planned_periods: c.planned,
          done_periods: plans.filter((p) => p.status === 'done').reduce((n, p) => n + p.periods, 0),
          overdue: plans.filter((p) => p.status === 'planned' && p.planned_date < today).length,
          upcoming: plans.filter((p) => p.status === 'planned' && p.planned_date >= today).length,
          last_done: done.length ? done[done.length - 1] : null,
        };
      });
  }

  private unit(id: string): StoredUnit {
    const u = this.units.find((x) => x.id === id);
    if (!u) throw fail(404, 'not_found', 'Syllabus unit not found.');
    return u;
  }

  addUnit(i: UnitInput): SyllabusUnit {
    if (!i.title.trim()) throw invalid('title', 'Enter a title.');
    if (i.parent_id && this.unit(i.parent_id).parent_id)
      throw fail(422, 'too_deep', 'Topics can’t have topics of their own.');
    const sort = this.units.filter(
      (u) =>
        u.class_id === i.class_id &&
        u.subject_id === i.subject_id &&
        u.parent_id === (i.parent_id ?? null),
    ).length;
    const u: StoredUnit = {
      id: nid('unit'),
      class_id: i.class_id,
      subject_id: i.subject_id,
      parent_id: i.parent_id ?? null,
      title: i.title.trim(),
      sort,
      planned_periods: i.planned_periods ?? null,
    };
    this.units.push(u);
    return { ...u, plan_count: 0, done_periods: 0, last_done: null, topics: [] };
  }

  updateUnit(id: string, title: string, periods: number | null): SyllabusUnit {
    const u = this.unit(id);
    if (!title.trim()) throw invalid('title', 'Enter a title.');
    u.title = title.trim();
    u.planned_periods = periods;
    return { ...u, plan_count: 0, done_periods: 0, last_done: null, topics: [] };
  }

  removeUnit(id: string): void {
    const u = this.unit(id);
    const ids = [u.id, ...this.units.filter((t) => t.parent_id === u.id).map((t) => t.id)];
    if (this.plans.some((p) => p.syllabus_unit_id && ids.includes(p.syllabus_unit_id)))
      throw fail(
        409,
        'unit_in_use',
        'Lesson plans point at this unit or its topics; move them first.',
      );
    this.units = this.units.filter((x) => !ids.includes(x.id));
  }

  moveUnit(id: string, by: -1 | 1): void {
    const u = this.unit(id);
    const siblings = this.units
      .filter(
        (x) =>
          x.class_id === u.class_id && x.subject_id === u.subject_id && x.parent_id === u.parent_id,
      )
      .sort((a, b) => a.sort - b.sort);
    const i = siblings.indexOf(u);
    const j = i + by;
    if (j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    siblings.forEach((x, k) => (x.sort = k));
  }

  copy(classId: string, subjectId: string): Syllabus {
    if (this.units.some((u) => u.class_id === classId && u.subject_id === subjectId))
      throw fail(409, 'syllabus_not_empty', 'This class subject already has a syllabus this year.');
    throw fail(422, 'nothing_to_copy', 'No earlier year has a syllabus for this class subject.');
  }

  // ---- lesson plans ----

  private view(p: StoredPlan): LessonPlan {
    const u = p.syllabus_unit_id ? this.units.find((x) => x.id === p.syllabus_unit_id) : undefined;
    const parent = u?.parent_id ? this.units.find((x) => x.id === u.parent_id) : undefined;
    return {
      ...p,
      unit_title: u?.title ?? '',
      parent_unit_title: parent?.title ?? '',
      overdue: p.status === 'planned' && p.planned_date < todayIso(),
      editable: true,
    };
  }

  planList(f: PlanFilter): LessonPlanSummary[] {
    const today = todayIso();
    const from = f.from ?? addDays(today, -7);
    const to = f.to ?? addDays(today, 28);
    return this.plans
      .filter(
        (p) =>
          p.planned_date >= from &&
          p.planned_date <= to &&
          (!f.section_id || p.section_id === f.section_id) &&
          (!f.subject_id || p.subject_id === f.subject_id) &&
          (!f.status || p.status === f.status),
      )
      .sort(
        (a, b) =>
          a.planned_date.localeCompare(b.planned_date) || a.created_at.localeCompare(b.created_at),
      )
      .map((p) => {
        const v = this.view(p);
        return {
          id: v.id,
          branch_id: v.branch_id,
          section_id: v.section_id,
          section_name: v.section_name,
          class_name: v.class_name,
          subject_id: v.subject_id,
          subject_name: v.subject_name,
          syllabus_unit_id: v.syllabus_unit_id,
          unit_title: v.unit_title,
          planned_date: v.planned_date,
          periods: v.periods,
          title: v.title,
          status: v.status,
          completed_at: v.completed_at,
          overdue: v.overdue,
        };
      });
  }

  private find(id: string): StoredPlan {
    const p = this.plans.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Lesson plan not found.');
    return p;
  }

  plan(id: string): LessonPlan {
    return this.view(this.find(id));
  }

  private check(i: LessonPlanInput): void {
    if (!i.title.trim()) throw invalid('title', 'Enter a title.');
    if (i.syllabus_unit_id) {
      const u = this.unit(i.syllabus_unit_id);
      const sec = SECTIONS.find((s) => s.id === i.section_id);
      if (u.subject_id !== i.subject_id || u.class_id !== sec?.class_id)
        throw invalid('syllabus_unit_id', 'Choose a unit of this class subject’s syllabus.');
    }
  }

  savePlan(id: string | null, i: LessonPlanInput): LessonPlan {
    this.check(i);
    if (!id) {
      const p = this.stored(i);
      this.plans.push(p);
      return this.view(p);
    }
    const old = this.find(id);
    if (old.status === 'done' && i.planned_date > todayIso())
      throw fail(422, 'future_lesson', 'A lesson can’t be marked done before its date.');
    const next = this.stored(i, {
      id,
      status: old.status,
      completed_at: old.completed_at,
      reflection: old.reflection,
      created_at: old.created_at,
    });
    this.plans = this.plans.map((p) => (p.id === id ? next : p));
    return this.view(next);
  }

  setStatus(id: string, status: PlanStatus, reflection?: string): LessonPlan {
    const p = this.find(id);
    if (status === 'done' && p.planned_date > todayIso())
      throw fail(422, 'future_lesson', 'A lesson can’t be marked done before its date.');
    p.status = status;
    p.completed_at = status === 'done' ? (p.completed_at ?? new Date().toISOString()) : null;
    if (reflection !== undefined) p.reflection = reflection.trim() || null;
    p.updated_at = new Date().toISOString();
    return this.view(p);
  }

  removePlan(id: string): void {
    const p = this.find(id);
    if (p.status === 'done')
      throw fail(
        409,
        'plan_done',
        'This lesson is marked done; mark it planned again before deleting it.',
      );
    this.plans = this.plans.filter((x) => x.id !== id);
  }
}
