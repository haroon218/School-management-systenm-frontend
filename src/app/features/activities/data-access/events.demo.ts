import { STAFF, STUDENTS, fail } from './activities.demo';
import type {
  Consent,
  EventFilter,
  EventInput,
  EventStatus,
  Expense,
  ExpenseInput,
  MyEvent,
  Participant,
  ParticipantsInput,
  Photo,
  SchoolEvent,
  SectionOption,
} from './events.models';

const SECTIONS: (SectionOption & { students: string[] })[] = [
  { id: 'sec-1a', name: 'Class 1 A', students: ['stu-1', 'stu-2'] },
  { id: 'sec-2a', name: 'Class 2 A', students: ['stu-3'] },
  { id: 'sec-2b', name: 'Class 2 B', students: ['stu-4'] },
];

/** A placeholder picture for demo photos (no storage in the demo workspace). */
const picture = (label: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#cbd5e1"/><text x="200" y="155" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#334155">${label.replace(/[<&>]/g, '')}</text></svg>`,
  );

interface Row extends SchoolEvent {
  people: Participant[];
  spending: Expense[];
  gallery: Photo[];
}

const days = (n: number, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

/** In-memory events for the demo workspace (mirrors D068's rules). */
export class EventsDemoBackend {
  private seq = 100;
  private rows: Row[] = [];

  constructor() {
    const trip = this.make('ev-1', 'Science museum trip', 'trip', days(10), days(10, 15));
    Object.assign(trip, {
      venue: 'Science museum',
      organiser_employee_id: 'emp-2',
      organiser_name: 'Sana Iqbal',
      budget_minor: 5000000,
      requires_consent: true,
      consent_note: 'Bring a packed lunch and water.',
      consent_due: days(7).slice(0, 10),
    });
    trip.people = [
      this.student('p-1', 'stu-1', '', 'pending'),
      this.student('p-2', 'stu-2', '', 'given'),
      this.staff('p-3', 'emp-2', 'Lead teacher'),
    ];
    trip.spending = [
      {
        id: 'x-1',
        description: 'Bus hire',
        amount_minor: 3500000,
        spent_on: days(-1).slice(0, 10),
        created_by_name: 'Demo Admin',
        created_at: days(-1),
      },
    ];
    const sports = this.make('ev-2', 'Annual sports day', 'sports_day', days(-20), days(-20, 16));
    Object.assign(sports, { venue: 'Main ground', status: 'completed' as EventStatus });
    sports.people = [this.student('p-4', 'stu-1', '100 m sprint', null)];
    sports.gallery = [
      {
        id: 'ph-1',
        file_id: 'f-1',
        caption: 'Opening march',
        shared: true,
        url: picture('Opening march'),
        expires_at: null,
        created_at: days(-20),
      },
    ];
    this.rows = [trip, sports];
  }

  sections(): SectionOption[] {
    return SECTIONS.map(({ id, name }) => ({ id, name }));
  }

  list(f: EventFilter): SchoolEvent[] {
    const now = new Date().toISOString();
    const t = f.q.trim().toLowerCase();
    return this.rows
      .filter(
        (e) => f.when === 'all' || (f.when === 'upcoming' ? e.ends_at >= now : e.ends_at < now),
      )
      .filter((e) => !f.type || e.type === f.type)
      .filter((e) => !f.status || e.status === f.status)
      .filter((e) => !f.mine || e.organiser_employee_id === 'emp-1')
      .filter((e) => !t || [e.title, e.venue].some((x) => x.toLowerCase().includes(t)))
      .sort((a, b) =>
        f.when === 'upcoming'
          ? a.starts_at.localeCompare(b.starts_at)
          : b.starts_at.localeCompare(a.starts_at),
      )
      .map((e) => this.view(e));
  }

  get(id: string): SchoolEvent {
    return this.view(this.row(id));
  }

  create(i: EventInput): SchoolEvent {
    this.check(i);
    const e = this.make(`ev-${++this.seq}`, i.title.trim(), i.type, i.starts_at, i.ends_at);
    this.apply(e, i);
    this.rows.push(e);
    return this.view(e);
  }

  update(id: string, i: EventInput): SchoolEvent {
    const e = this.open(id);
    this.check(i);
    const was = e.requires_consent;
    this.apply(e, i);
    if (i.requires_consent && !was)
      for (const p of e.people)
        if (p.kind === 'student' && !p.consent_status) p.consent_status = 'pending';
    if (!i.requires_consent && was)
      for (const p of e.people)
        Object.assign(p, {
          consent_status: null,
          consent_at: null,
          consent_note: '',
          consent_by_name: '',
        });
    return this.view(e);
  }

  setStatus(id: string, status: EventStatus): SchoolEvent {
    const e = this.row(id);
    e.status = status;
    return this.view(e);
  }

  remove(id: string): void {
    const e = this.row(id);
    if (e.people.length || e.spending.length || e.gallery.length)
      throw fail(
        422,
        'event_has_records',
        'The event has participants, spending or photos, so cancel it instead.',
      );
    this.rows = this.rows.filter((x) => x.id !== id);
  }

  participants(id: string): Participant[] {
    return [...this.row(id).people].sort(
      (a, b) =>
        (a.kind === 'staff' ? 1 : 0) - (b.kind === 'staff' ? 1 : 0) || a.name.localeCompare(b.name),
    );
  }

  add(id: string, i: ParticipantsInput): { added: number; skipped: number } {
    const e = this.open(id);
    if (!i.student_ids.length && !i.section_ids.length && !i.employee_ids.length)
      throw fail(422, 'validation_failed', 'Choose students, sections or staff to add.');
    const students = new Set(i.student_ids);
    for (const s of SECTIONS)
      if (i.section_ids.includes(s.id)) s.students.forEach((x) => students.add(x));
    let added = 0;
    let skipped = 0;
    for (const sid of students) {
      if (e.people.some((p) => p.student_id === sid)) {
        skipped++;
        continue;
      }
      e.people.push(
        this.student(`p-${++this.seq}`, sid, i.role ?? '', e.requires_consent ? 'pending' : null),
      );
      added++;
    }
    for (const eid of new Set(i.employee_ids)) {
      if (e.people.some((p) => p.employee_id === eid)) {
        skipped++;
        continue;
      }
      e.people.push(this.staff(`p-${++this.seq}`, eid, i.role ?? ''));
      added++;
    }
    if (!added && !i.section_ids.length)
      throw fail(409, 'already_participant', 'Already taking part in the event.');
    return { added, skipped };
  }

  setRole(pid: string, role: string | null): void {
    this.person(pid).p.role = role ?? '';
  }

  removeParticipant(pid: string): void {
    const { e, p } = this.person(pid);
    e.people = e.people.filter((x) => x !== p);
  }

  recordConsent(pid: string, status: Consent, note: string | null): void {
    const { e, p } = this.person(pid);
    if (!e.requires_consent || p.kind !== 'student')
      throw fail(422, 'consent_not_required', 'This event doesn’t ask for consent.');
    Object.assign(p, {
      consent_status: status,
      consent_at: status === 'pending' ? null : new Date().toISOString(),
      consent_note: status === 'pending' ? '' : (note ?? ''),
      consent_by_name: status === 'pending' ? '' : 'Demo Admin',
    });
  }

  requestConsent(id: string): { requested: number } {
    const e = this.open(id);
    if (!e.requires_consent)
      throw fail(422, 'consent_not_required', 'This event doesn’t ask for consent.');
    if (e.status !== 'planned')
      throw fail(422, 'event_completed', 'The event has already taken place.');
    const n = e.people.filter((p) => p.consent_status === 'pending').length;
    if (!n) throw fail(422, 'nothing_pending', 'Nobody is waiting to give consent.');
    e.consent_requested_at = new Date().toISOString();
    return { requested: n };
  }

  expenses(id: string): Expense[] {
    return this.row(id).spending;
  }

  addExpense(id: string, i: ExpenseInput): SchoolEvent {
    const e = this.open(id);
    e.spending.push({
      id: `x-${++this.seq}`,
      ...i,
      description: i.description.trim(),
      created_by_name: 'Demo Admin',
      created_at: new Date().toISOString(),
    });
    return this.view(e);
  }

  deleteExpense(xid: string): void {
    for (const e of this.rows) e.spending = e.spending.filter((x) => x.id !== xid);
  }

  photos(id: string, sharedOnly = false): Photo[] {
    return this.row(id).gallery.filter((p) => !sharedOnly || p.shared);
  }

  addPhoto(id: string, name: string, caption: string | null, shared: boolean): Photo {
    const e = this.open(id);
    const p: Photo = {
      id: `ph-${++this.seq}`,
      file_id: `f-${this.seq}`,
      caption: caption ?? '',
      shared,
      url: picture(caption || name),
      expires_at: null,
      created_at: new Date().toISOString(),
    };
    e.gallery.push(p);
    return p;
  }

  updatePhoto(phid: string, caption: string | null, shared: boolean): void {
    const p = this.rows.flatMap((e) => e.gallery).find((x) => x.id === phid);
    if (!p) throw fail(404, 'not_found', 'Photo not found.');
    Object.assign(p, { caption: caption ?? '', shared });
  }

  deletePhoto(phid: string): void {
    for (const e of this.rows) e.gallery = e.gallery.filter((x) => x.id !== phid);
  }

  myEvents(studentId: string): MyEvent[] {
    if (studentId !== 'stu-1') throw fail(404, 'not_found', 'Student not found.');
    const now = new Date().toISOString();
    return this.rows
      .filter((e) => e.status !== 'cancelled')
      .flatMap((e) => {
        const p = e.people.find((x) => x.student_id === studentId);
        if (!p) return [];
        return [
          {
            id: e.id,
            title: e.title,
            type: e.type,
            description: e.description,
            venue: e.venue,
            starts_at: e.starts_at,
            ends_at: e.ends_at,
            status: e.status,
            role: p.role,
            requires_consent: e.requires_consent,
            consent_note: e.consent_note,
            consent_due: e.consent_due,
            consent_status: p.consent_status,
            my_note: p.consent_note,
            can_answer: e.requires_consent && e.status === 'planned' && now < e.starts_at,
            photo_count: e.gallery.filter((g) => g.shared).length,
          },
        ];
      })
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  }

  myConsent(id: string, studentId: string, decision: Consent, note: string | null): void {
    const mine = this.myEvents(studentId).find((e) => e.id === id);
    if (!mine) throw fail(404, 'not_found', 'Event not found.');
    if (!mine.requires_consent)
      throw fail(422, 'consent_not_required', 'This event doesn’t ask for consent.');
    if (!mine.can_answer)
      throw fail(422, 'consent_closed', 'Consent can no longer be changed for this event.');
    const p = this.row(id).people.find((x) => x.student_id === studentId)!;
    Object.assign(p, {
      consent_status: decision,
      consent_at: new Date().toISOString(),
      consent_note: note ?? '',
      consent_by_name: 'Demo Parent',
    });
  }

  myPhotos(id: string, studentId: string): Photo[] {
    if (!this.myEvents(studentId).some((e) => e.id === id))
      throw fail(404, 'not_found', 'Event not found.');
    return this.photos(id, true);
  }

  private check(i: EventInput): void {
    if (!i.title.trim()) throw fail(422, 'validation_failed', 'Enter a title.');
    if (i.ends_at < i.starts_at)
      throw fail(422, 'validation_failed', 'The event must end after it starts.');
  }

  private apply(e: Row, i: EventInput): void {
    Object.assign(e, {
      title: i.title.trim(),
      type: i.type,
      description: i.description ?? '',
      venue: i.venue ?? '',
      starts_at: i.starts_at,
      ends_at: i.ends_at,
      organiser_employee_id: i.organiser_employee_id,
      organiser_name: STAFF.find((s) => s.id === i.organiser_employee_id)?.name ?? '',
      budget_minor: i.budget_minor,
      requires_consent: i.requires_consent,
      consent_note: i.requires_consent ? (i.consent_note ?? '') : '',
      consent_due: i.requires_consent ? i.consent_due : null,
    });
  }

  private view(e: Row): SchoolEvent {
    const { people, spending, gallery, ...rest } = e;
    const spent = spending.reduce((n, x) => n + x.amount_minor, 0);
    const count = (c: Consent) => people.filter((p) => p.consent_status === c).length;
    return {
      ...rest,
      spent_minor: spent,
      over_budget: e.budget_minor !== null && spent > e.budget_minor,
      consent: { given: count('given'), declined: count('declined'), pending: count('pending') },
      student_count: people.filter((p) => p.kind === 'student').length,
      staff_count: people.filter((p) => p.kind === 'staff').length,
      photo_count: gallery.length,
    };
  }

  private row(id: string): Row {
    const e = this.rows.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Event not found.');
    return e;
  }

  private open(id: string): Row {
    const e = this.row(id);
    if (e.status === 'cancelled')
      throw fail(422, 'event_cancelled', 'The event is cancelled; reopen it first.');
    return e;
  }

  private person(pid: string): { e: Row; p: Participant } {
    for (const e of this.rows) {
      const p = e.people.find((x) => x.id === pid);
      if (p) {
        if (e.status === 'cancelled')
          throw fail(422, 'event_cancelled', 'The event is cancelled; reopen it first.');
        return { e, p };
      }
    }
    throw fail(404, 'not_found', 'Participant not found.');
  }

  private student(id: string, sid: string, role: string, consent: Consent | null): Participant {
    const s = STUDENTS.find((x) => x.id === sid);
    if (!s)
      throw fail(
        422,
        'not_enrolled',
        'The student isn’t enrolled at this branch in the event’s year.',
      );
    return {
      id,
      kind: 'student',
      student_id: s.id,
      employee_id: null,
      name: s.name,
      code: s.code,
      detail: s.detail,
      role,
      consent_status: consent,
      consent_at: consent === 'given' ? new Date().toISOString() : null,
      consent_note: '',
      consent_by_name: consent === 'given' ? 'Demo Parent' : '',
    };
  }

  private staff(id: string, eid: string, role: string): Participant {
    const s = STAFF.find((x) => x.id === eid);
    if (!s) throw fail(422, 'invalid_employee', 'Choose current staff members of the branch.');
    return {
      id,
      kind: 'staff',
      student_id: null,
      employee_id: s.id,
      name: s.name,
      code: s.code,
      detail: s.detail,
      role,
      consent_status: null,
      consent_at: null,
      consent_note: '',
      consent_by_name: '',
    };
  }

  private make(
    id: string,
    title: string,
    type: SchoolEvent['type'],
    starts: string,
    ends: string,
  ): Row {
    return {
      id,
      branch_id: 'b-main',
      academic_year_id: 'ay-1',
      year_name: '2026-27',
      title,
      type,
      description: '',
      venue: '',
      starts_at: starts,
      ends_at: ends,
      organiser_employee_id: null,
      organiser_name: '',
      budget_minor: null,
      spent_minor: 0,
      over_budget: false,
      requires_consent: false,
      consent_note: '',
      consent_due: null,
      consent_requested_at: null,
      consent: { given: 0, declined: 0, pending: 0 },
      status: 'planned',
      student_count: 0,
      staff_count: 0,
      photo_count: 0,
      can_manage: true,
      created_at: new Date().toISOString(),
      people: [],
      spending: [],
      gallery: [],
    };
  }
}
