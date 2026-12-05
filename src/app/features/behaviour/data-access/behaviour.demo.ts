import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  ActionInput,
  AwardInput,
  Behaviour,
  BoardRow,
  Child,
  ClassOption,
  Incident,
  IncidentFilter,
  IncidentInput,
  Person,
  PointsEntry,
} from './behaviour.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

interface Kid {
  id: string;
  name: string;
  code: string;
  class_id: string;
  class_name: string;
  section: string;
}

/** Same ids and names as the Students demo. */
const STUDENTS: Kid[] = [
  {
    id: 'stu-1',
    name: 'Ahmed Khan',
    code: 'GGS-01000',
    class_id: 'cls-1',
    class_name: 'Class 1',
    section: 'A',
  },
  {
    id: 'stu-2',
    name: 'Noor Malik',
    code: 'GGS-01001',
    class_id: 'cls-1',
    class_name: 'Class 1',
    section: 'A',
  },
  {
    id: 'stu-3',
    name: 'Hamza Qureshi',
    code: 'GGS-01002',
    class_id: 'cls-2',
    class_name: 'Class 2',
    section: 'A',
  },
  {
    id: 'stu-4',
    name: 'Inaya Qureshi',
    code: 'GGS-01003',
    class_id: 'cls-2',
    class_name: 'Class 2',
    section: 'B',
  },
];

const ago = (days: number, hours = 0) =>
  new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
const dayAgo = (days: number) => todayIso(new Date(Date.now() - days * 86400000));

/** In-memory discipline and points for the demo workspace (mirrors D066's rules). */
export class BehaviourDemoBackend {
  private seq = 100;
  private incidents: Incident[] = [
    this.make(
      'in1',
      'stu-3',
      ago(1, 3),
      'fighting',
      'moderate',
      'Playground',
      'Pushed a classmate in the lunch queue.',
    ),
    this.make(
      'in2',
      'stu-1',
      ago(4),
      'devices',
      'minor',
      'Class 1 A',
      'Phone out during the maths test.',
    ),
  ];
  private points: PointsEntry[] = [
    this.entry('pt1', 'stu-2', 3, 'Helped a new student settle in', dayAgo(0)),
    this.entry('pt2', 'stu-1', 2, 'Excellent science project', dayAgo(2)),
    this.entry('pt3', 'stu-1', -1, 'Late homework', dayAgo(3)),
    this.entry('pt4', 'stu-3', 1, 'Tidied the library corner', dayAgo(5)),
  ];

  constructor() {
    const fight = this.incidents[0];
    fight.actions = [
      {
        id: 'ac1',
        action: 'detention',
        details: 'Friday after school',
        starts_on: dayAgo(-1),
        ends_on: null,
        taken_by_name: 'Demo Admin',
        created_at: ago(1),
      },
    ];
    const phone = this.incidents[1];
    phone.status = 'resolved';
    phone.resolution = 'Phone kept in the office for a week.';
    phone.resolved_at = ago(3);
    phone.guardian_notified_at = ago(4);
  }

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter(
      (s) => s.name.toLowerCase().includes(t) || s.code.toLowerCase().includes(t),
    ).map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      detail: `${s.class_name} ${s.section}`,
    }));
  }

  classes(): ClassOption[] {
    return [
      { id: 'cls-1', name: 'Class 1' },
      { id: 'cls-2', name: 'Class 2' },
    ];
  }

  list(f: IncidentFilter): Incident[] {
    const t = f.q.trim().toLowerCase();
    return this.incidents
      .filter((i) => !f.status || i.status === f.status)
      .filter((i) => !f.severity || i.severity === f.severity)
      .filter(
        (i) =>
          !t ||
          [i.student_name, i.admission_no, i.description].some((x) => x.toLowerCase().includes(t)),
      )
      .map((i) => this.summary(i))
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  }

  get(id: string): Incident {
    return this.incident(id);
  }

  report(i: IncidentInput): Incident {
    const s = this.kid(i.student_id);
    if (!i.description.trim()) throw fail(422, 'validation_failed', 'Describe what happened.');
    const inc = this.make(
      `in${++this.seq}`,
      s.id,
      new Date().toISOString(),
      i.category,
      i.severity,
      i.location ?? '',
      i.description.trim(),
    );
    inc.witnesses = i.witnesses ?? '';
    this.incidents.push(inc);
    if (i.notify_guardian) inc.guardian_notified_at = new Date().toISOString();
    return inc;
  }

  update(id: string, i: IncidentInput): Incident {
    const inc = this.open(id);
    Object.assign(inc, {
      category: i.category,
      severity: i.severity,
      location: i.location ?? '',
      description: i.description.trim(),
      witnesses: i.witnesses ?? '',
    });
    return inc;
  }

  addAction(id: string, a: ActionInput): Incident {
    const inc = this.open(id);
    if (a.action === 'suspension' && (!a.starts_on || !a.ends_on))
      throw fail(422, 'suspension_dates', 'A suspension needs a start and an end date.');
    if (a.starts_on && a.ends_on && a.ends_on < a.starts_on)
      throw fail(422, 'invalid_range', 'The end date must be on or after the start date.');
    inc.actions!.push({
      id: `ac${++this.seq}`,
      action: a.action,
      details: a.details ?? '',
      starts_on: a.starts_on ?? a.ends_on,
      ends_on: a.ends_on,
      taken_by_name: 'Demo Admin',
      created_at: new Date().toISOString(),
    });
    inc.action_count = inc.actions!.length;
    return inc;
  }

  removeAction(actionId: string): Incident {
    const inc = this.incidents.find((i) => i.actions?.some((a) => a.id === actionId));
    if (!inc) throw fail(404, 'not_found', 'Action not found.');
    this.open(inc.id);
    inc.actions = inc.actions!.filter((a) => a.id !== actionId);
    inc.action_count = inc.actions.length;
    return inc;
  }

  resolve(id: string, resolution: string): Incident {
    const inc = this.incident(id);
    if (inc.status === 'resolved')
      throw fail(422, 'already_resolved', 'The incident is already resolved.');
    if (!resolution.trim())
      throw fail(422, 'validation_failed', 'Say how the incident was resolved.');
    Object.assign(inc, {
      status: 'resolved',
      resolution: resolution.trim(),
      resolved_at: new Date().toISOString(),
    });
    return inc;
  }

  reopen(id: string): Incident {
    const inc = this.incident(id);
    if (inc.status === 'open')
      throw fail(422, 'not_resolved', 'Only a resolved incident can be reopened.');
    Object.assign(inc, { status: 'open', resolution: '', resolved_at: null });
    return inc;
  }

  notify(id: string): Incident {
    const inc = this.incident(id);
    if (inc.guardian_notified_at)
      throw fail(409, 'already_notified', 'Guardians have already been told about this incident.');
    inc.guardian_notified_at = new Date().toISOString();
    return inc;
  }

  remove(id: string): void {
    const inc = this.incident(id);
    if (inc.guardian_notified_at)
      throw fail(
        422,
        'incident_notified',
        'Guardians have been told about this incident, so it can’t be deleted; resolve it instead.',
      );
    this.incidents = this.incidents.filter((i) => i.id !== id);
  }

  board(classId: string): BoardRow[] {
    return STUDENTS.filter((s) => s.class_id === classId)
      .map((s) => ({
        student_id: s.id,
        name: s.name,
        admission_no: s.code,
        class_name: s.class_name,
        section_name: s.section,
        ...this.totals(s.id),
      }))
      .sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  }

  pointsLog(classId: string): PointsEntry[] {
    const ids = new Set(
      STUDENTS.filter((s) => !classId || s.class_id === classId).map((s) => s.id),
    );
    return this.points
      .filter((p) => ids.has(p.student_id))
      .sort(
        (a, b) =>
          b.awarded_on.localeCompare(a.awarded_on) || b.created_at.localeCompare(a.created_at),
      );
  }

  award(i: AwardInput): { students: number; points: number } {
    if (!i.points || i.points < -10 || i.points > 10)
      throw fail(422, 'validation_failed', 'Choose between −10 and +10 points.');
    if (!i.reason.trim()) throw fail(422, 'validation_failed', 'Say what the points are for.');
    const ids = [...new Set(i.student_ids)];
    if (!ids.length) throw fail(422, 'validation_failed', 'Choose at least one student.');
    for (const id of ids)
      this.points.push(
        this.entry(`pt${++this.seq}`, this.kid(id).id, i.points, i.reason.trim(), todayIso()),
      );
    return { students: ids.length, points: i.points };
  }

  removePoints(id: string): void {
    const p = this.points.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Points entry not found.');
    this.points = this.points.filter((x) => x.id !== id);
  }

  myChildren(): Child[] {
    return [{ student_id: 'stu-1', full_name: 'Ahmed Khan' }];
  }

  myBehaviour(id: string): Behaviour {
    if (!this.myChildren().some((c) => c.student_id === id))
      throw fail(404, 'not_found', 'Student not found.');
    const s = this.kid(id);
    const since = dayAgo(90);
    return {
      student: {
        id: s.id,
        name: s.name,
        admission_no: s.code,
        class_name: `${s.class_name} ${s.section}`,
      },
      totals: this.totals(id),
      points: this.points
        .filter((p) => p.student_id === id && p.awarded_on >= since)
        .map(({ awarded_by_name: _a, ...p }) => ({ ...p, can_remove: false }))
        .sort((a, b) => b.awarded_on.localeCompare(a.awarded_on)),
      incidents: this.incidents
        .filter((i) => i.student_id === id && i.guardian_notified_at)
        .map(({ witnesses: _w, reported_by_name: _r, ...i }) => ({
          ...i,
          actions: (i.actions ?? []).map(({ taken_by_name: _t, ...a }) => a),
        })),
    };
  }

  private totals(id: string) {
    const mine = this.points.filter((p) => p.student_id === id);
    const merits = mine.filter((p) => p.points > 0).reduce((n, p) => n + p.points, 0);
    const demerits = -mine.filter((p) => p.points < 0).reduce((n, p) => n + p.points, 0);
    return { merits, demerits, net: merits - demerits };
  }

  private summary(i: Incident): Incident {
    const { actions: _a, ...rest } = i;
    return { ...rest, action_count: i.actions?.length ?? 0 };
  }

  private incident(id: string): Incident {
    const i = this.incidents.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Incident not found.');
    return i;
  }

  private open(id: string): Incident {
    const i = this.incident(id);
    if (i.status !== 'open')
      throw fail(422, 'incident_resolved', 'Reopen the incident before changing it.');
    return i;
  }

  private kid(id: string): Kid {
    const s = STUDENTS.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    return s;
  }

  private entry(
    id: string,
    studentId: string,
    points: number,
    reason: string,
    on: string,
  ): PointsEntry {
    const s = this.kid(studentId);
    return {
      id,
      student_id: s.id,
      student_name: s.name,
      admission_no: s.code,
      points,
      reason,
      awarded_on: on,
      awarded_by_name: 'Demo Admin',
      can_remove: true,
      created_at: new Date().toISOString(),
    };
  }

  private make(
    id: string,
    studentId: string,
    at: string,
    category: string,
    severity: Incident['severity'],
    location: string,
    description: string,
  ): Incident {
    const s = this.kid(studentId);
    return {
      id,
      branch_id: 'b-main',
      student_id: s.id,
      student_name: s.name,
      admission_no: s.code,
      class_name: `${s.class_name} ${s.section}`,
      occurred_at: at,
      category,
      severity,
      location,
      description,
      witnesses: '',
      status: 'open',
      resolution: '',
      resolved_at: null,
      guardian_notified_at: null,
      reported_by_name: 'Demo Admin',
      action_count: 0,
      actions: [],
      created_at: at,
    };
  }
}
