import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  Call,
  CallInput,
  DayFilter,
  EmployeeHit,
  GatePass,
  GatePassInput,
  Pickup,
  PickupCard,
  Postal,
  PostalInput,
  StudentHit,
  Summary,
  Visitor,
  VisitorInput,
} from './front-office.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const BRANCH = 'b-main';
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const dayOf = (ts: string) => todayIso(new Date(ts));

const STUDENTS: (StudentHit & { pickups: Pickup[] })[] = [
  {
    id: 'st-ali',
    name: 'Ali Raza',
    code: 'ADM-0001',
    detail: 'Grade 5 A',
    pickups: [
      pk('g-raza', 'Raza Ahmed', 'Father', '0300-1112233', '35202-1234567-1', true),
      pk('g-nadia', 'Nadia Raza', 'Mother', '0300-4445566', '', true),
      pk('g-imran', 'Imran Ahmed', 'Uncle', '0321-7778899', '', false),
    ],
  },
  {
    id: 'st-sara',
    name: 'Sara Khan',
    code: 'ADM-0002',
    detail: 'Grade 5 A',
    pickups: [pk('g-ayesha', 'Ayesha Khan', 'Mother', '0333-2223344', '', true)],
  },
  {
    id: 'st-hamza',
    name: 'Hamza Iqbal',
    code: 'ADM-0003',
    detail: 'Grade 4 B',
    pickups: [pk('g-iqbal', 'Muhammad Iqbal', 'Father', '0345-5556677', '', true)],
  },
];

const EMPLOYEES: EmployeeHit[] = [
  { id: 'em-amina', name: 'Amina Sheikh', code: 'EMP-0002', detail: 'Principal' },
  { id: 'em-farhan', name: 'Farhan Ali', code: 'EMP-0007', detail: 'Accountant' },
  { id: 'em-hina', name: 'Hina Malik', code: 'EMP-0004', detail: 'Teacher' },
];

function pk(
  id: string,
  name: string,
  relationship: string,
  phone: string,
  national_id: string,
  can_pickup: boolean,
): Pickup {
  return {
    guardian_id: id,
    name,
    relationship,
    phone,
    national_id,
    photo_file_id: null,
    can_pickup,
  };
}

const match = (q: string | undefined, ...fields: string[]) =>
  !q || fields.some((f) => f.toLowerCase().includes(q.trim().toLowerCase()));

/** In-memory front desk for the demo workspace (mirrors D063's rules). */
export class FrontOfficeDemoBackend {
  private seq = 100;
  private passNo = 3;
  private visitors: Visitor[] = [
    visitor('v1', 'Khalid Mehmood', 'parent', 'Hina Malik', 'em-hina', ago(25), null, 'V-12'),
    visitor('v2', 'Rashid Traders', 'vendor', 'Farhan Ali', 'em-farhan', ago(70), null, 'V-07'),
    visitor('v3', 'Saima Javed', 'admission', 'Admissions desk', null, ago(180), ago(140), ''),
  ];
  private passes: GatePass[] = [
    {
      id: 'gp1',
      branch_id: BRANCH,
      pass_no: 'GP-00002',
      student_id: 'st-hamza',
      student_name: 'Hamza Iqbal',
      admission_no: 'ADM-0003',
      class_name: 'Grade 4 B',
      guardian_id: 'g-iqbal',
      picked_by_name: 'Muhammad Iqbal',
      picked_by_relation: 'Father',
      picked_by_phone: '0345-5556677',
      picked_by_id_no: '',
      authorised: true,
      override_reason: '',
      reason: 'Dentist appointment',
      out_at: ago(150),
      returned_at: ago(60),
      issued_by_name: 'Demo Admin',
    },
  ];
  private post: Postal[] = [
    postal('p1', 'in', todayIso(), 'Board of Secondary Education', 'letter', 'TCS', 'Principal'),
    postal('p2', 'out', todayIso(), 'City District Office', 'document', 'Leopards', ''),
  ];
  private calls: Call[] = [
    call('c1', 'in', ago(90), 'Mrs. Tahira', 'enquiry', addDays(todayIso(), -1), null),
    call('c2', 'out', ago(30), 'Bright Stationers', 'vendor', null, null),
  ];
  private me = 'Demo Admin';

  students(q: string): StudentHit[] {
    return STUDENTS.filter((s) => match(q, s.name, s.code)).map(({ pickups: _, ...s }) => s);
  }

  employees(q: string): EmployeeHit[] {
    return EMPLOYEES.filter((e) => match(q, e.name, e.code));
  }

  summary(): Summary {
    const today = todayIso();
    return {
      date: today,
      visitors_today: this.visitors.filter((v) => dayOf(v.in_at) === today).length,
      inside_now: this.visitors.filter((v) => !v.out_at).length,
      gate_passes_today: this.passes.filter((p) => dayOf(p.out_at) === today).length,
      post_today: this.post.filter((p) => p.date === today).length,
      post_pending: this.post.filter((p) => p.direction === 'in' && !p.handed_over_at).length,
      calls_today: this.calls.filter((c) => dayOf(c.called_at) === today).length,
      follow_ups_due: this.calls.filter((c) => due(c)).length,
    };
  }

  // ── Visitors ──

  visitorList(f: DayFilter, inside: boolean): Visitor[] {
    return this.visitors
      .filter((v) => (inside ? !v.out_at : !f.date || dayOf(v.in_at) === f.date))
      .filter((v) => match(f.q, v.name, v.phone, v.to_meet, v.badge_no))
      .sort((a, b) => b.in_at.localeCompare(a.in_at));
  }

  checkIn(input: VisitorInput): Visitor {
    const v: Visitor = {
      ...visitor(
        `v${++this.seq}`,
        input.name,
        input.purpose,
        '',
        null,
        new Date().toISOString(),
        null,
        '',
      ),
      ...this.visitorFields(input),
    };
    this.visitors.push(v);
    return v;
  }

  updateVisitor(id: string, input: VisitorInput): Visitor {
    const v = this.visitor(id);
    Object.assign(v, this.visitorFields(input));
    return v;
  }

  checkOut(id: string): Visitor {
    const v = this.visitor(id);
    if (v.out_at) throw fail(409, 'already_checked_out', 'This visitor has already left.');
    v.out_at = new Date().toISOString();
    return v;
  }

  deleteVisitor(id: string): void {
    this.visitor(id);
    this.visitors = this.visitors.filter((v) => v.id !== id);
  }

  private visitor(id: string): Visitor {
    const v = this.visitors.find((x) => x.id === id);
    if (!v) throw fail(404, 'not_found', 'Visitor not found.');
    return v;
  }

  private visitorFields(i: VisitorInput): Partial<Visitor> {
    const emp = EMPLOYEES.find((e) => e.id === i.employee_id);
    return {
      name: i.name,
      phone: i.phone ?? '',
      purpose: i.purpose,
      purpose_note: i.purpose_note ?? '',
      employee_id: emp?.id ?? null,
      employee_name: emp?.name ?? '',
      to_meet: i.to_meet ?? emp?.name ?? '',
      id_proof: i.id_proof ?? '',
      people: i.people || 1,
      badge_no: i.badge_no ?? '',
      notes: i.notes ?? '',
    };
  }

  // ── Gate passes ──

  pickups(studentId: string): PickupCard {
    const s = STUDENTS.find((x) => x.id === studentId);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    return {
      student_id: s.id,
      student_name: s.name,
      admission_no: s.code,
      class_name: s.detail,
      status: 'active',
      pickups: s.pickups,
      open_pass: this.passes.find((p) => p.student_id === s.id && !p.returned_at) ?? null,
    };
  }

  passList(f: DayFilter): GatePass[] {
    return this.passes
      .filter((p) => !f.date || dayOf(p.out_at) === f.date)
      .filter((p) => match(f.q, p.student_name, p.admission_no, p.picked_by_name, p.pass_no))
      .sort((a, b) => b.out_at.localeCompare(a.out_at));
  }

  issue(input: GatePassInput, canOverride: boolean): GatePass {
    const card = this.pickups(input.student_id);
    if (card.open_pass)
      throw fail(
        409,
        'already_out',
        'This student already left on a gate pass that hasn’t been closed.',
      );
    const g = input.guardian_id
      ? card.pickups.find((p) => p.guardian_id === input.guardian_id)
      : null;
    if (input.guardian_id && !g)
      throw fail(422, 'not_guardian', 'This guardian isn’t linked to the student.');
    const authorised = !!g?.can_pickup;
    const name = input.picked_by_name ?? g?.name;
    const relation = input.picked_by_relation ?? g?.relationship;
    if (!name) throw fail(422, 'validation_failed', 'Enter who is taking the student.');
    if (!relation)
      throw fail(422, 'validation_failed', 'Enter how they’re related to the student.');
    if (!authorised && !canOverride)
      throw fail(
        403,
        'pickup_not_authorised',
        'This person isn’t on the student’s pick-up list; someone allowed to override must issue the pass.',
      );
    if (!authorised && !input.override_reason)
      throw fail(
        422,
        'validation_failed',
        'Say why the student may leave with someone not on their pick-up list.',
      );
    if (!input.reason.trim())
      throw fail(422, 'validation_failed', 'Enter why the student is leaving early.');
    const p: GatePass = {
      id: `gp${++this.seq}`,
      branch_id: BRANCH,
      pass_no: `GP-${String(this.passNo++).padStart(5, '0')}`,
      student_id: card.student_id,
      student_name: card.student_name,
      admission_no: card.admission_no,
      class_name: card.class_name,
      guardian_id: g?.guardian_id ?? null,
      picked_by_name: name,
      picked_by_relation: relation,
      picked_by_phone: input.picked_by_phone ?? g?.phone ?? '',
      picked_by_id_no: input.picked_by_id_no ?? g?.national_id ?? '',
      authorised,
      override_reason: authorised ? '' : (input.override_reason ?? ''),
      reason: input.reason.trim(),
      out_at: new Date().toISOString(),
      returned_at: null,
      issued_by_name: this.me,
    };
    this.passes.push(p);
    return p;
  }

  returned(id: string): GatePass {
    const p = this.passes.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Gate pass not found.');
    if (p.returned_at) throw fail(409, 'already_returned', 'The student is already back.');
    p.returned_at = new Date().toISOString();
    return p;
  }

  // ── Post ──

  postList(f: DayFilter, direction: string, pending: boolean): Postal[] {
    return this.post
      .filter((p) =>
        pending ? p.direction === 'in' && !p.handed_over_at : !f.date || p.date === f.date,
      )
      .filter((p) => !direction || p.direction === direction)
      .filter((p) => match(f.q, p.party, p.subject, p.reference_no, p.internal_party))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  logPost(input: PostalInput): Postal {
    const p: Postal = {
      ...postal(`p${++this.seq}`, input.direction, input.date, input.party, input.kind, '', ''),
      ...this.postFields(input),
    };
    this.post.push(p);
    return p;
  }

  updatePost(id: string, input: PostalInput): Postal {
    return Object.assign(this.postal(id), this.postFields(input));
  }

  handOver(id: string, to: string): Postal {
    const p = this.postal(id);
    if (p.direction !== 'in')
      throw fail(422, 'outgoing_post', 'Only incoming post is handed over.');
    if (p.handed_over_at)
      throw fail(409, 'already_handed_over', 'This post has already been handed over.');
    p.handed_over_at = new Date().toISOString();
    p.handed_over_to = to;
    return p;
  }

  deletePost(id: string): void {
    this.postal(id);
    this.post = this.post.filter((p) => p.id !== id);
  }

  private postal(id: string): Postal {
    const p = this.post.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Postal entry not found.');
    return p;
  }

  private postFields(i: PostalInput): Partial<Postal> {
    return {
      direction: i.direction,
      date: i.date,
      party: i.party,
      address: i.address ?? '',
      kind: i.kind,
      courier: i.courier ?? '',
      reference_no: i.reference_no ?? '',
      subject: i.subject ?? '',
      internal_party: i.internal_party ?? '',
      notes: i.notes ?? '',
    };
  }

  // ── Calls ──

  callList(f: DayFilter, purpose: string, dueOnly: boolean): Call[] {
    return this.calls
      .map((c) => ({ ...c, follow_up_due: due(c) }))
      .filter((c) => (dueOnly ? c.follow_up_due : !f.date || dayOf(c.called_at) === f.date))
      .filter((c) => !purpose || c.purpose === purpose)
      .filter((c) => match(f.q, c.name, c.phone, c.notes))
      .sort((a, b) => b.called_at.localeCompare(a.called_at));
  }

  logCall(input: CallInput): Call {
    const c = {
      ...call(
        `c${++this.seq}`,
        input.direction,
        new Date().toISOString(),
        input.name,
        input.purpose,
        null,
        null,
      ),
      ...this.callFields(input),
    };
    this.calls.push(c);
    return { ...c, follow_up_due: due(c) };
  }

  updateCall(id: string, input: CallInput): Call {
    const c = Object.assign(this.call(id), this.callFields(input));
    return { ...c, follow_up_due: due(c) };
  }

  followUp(id: string, done: boolean): Call {
    const c = this.call(id);
    if (!c.follow_up_on) throw fail(422, 'no_follow_up', 'This call has no follow-up date.');
    c.followed_up_at = done ? new Date().toISOString() : null;
    return { ...c, follow_up_due: due(c) };
  }

  deleteCall(id: string): void {
    this.call(id);
    this.calls = this.calls.filter((c) => c.id !== id);
  }

  private call(id: string): Call {
    const c = this.calls.find((x) => x.id === id);
    if (!c) throw fail(404, 'not_found', 'Call not found.');
    return c;
  }

  private callFields(i: CallInput): Partial<Call> {
    return {
      direction: i.direction,
      name: i.name,
      phone: i.phone ?? '',
      purpose: i.purpose,
      notes: i.notes ?? '',
      duration_minutes: i.duration_minutes,
      follow_up_on: i.follow_up_on,
    };
  }
}

const due = (c: Call) => !!c.follow_up_on && !c.followed_up_at && c.follow_up_on <= todayIso();

function visitor(
  id: string,
  name: string,
  purpose: Visitor['purpose'],
  toMeet: string,
  employeeId: string | null,
  inAt: string,
  outAt: string | null,
  badge: string,
): Visitor {
  return {
    id,
    branch_id: BRANCH,
    name,
    phone: '',
    purpose,
    purpose_note: '',
    to_meet: toMeet,
    employee_id: employeeId,
    employee_name: employeeId ? toMeet : '',
    id_proof: '',
    people: 1,
    badge_no: badge,
    in_at: inAt,
    out_at: outAt,
    notes: '',
  };
}

function postal(
  id: string,
  direction: Postal['direction'],
  date: string,
  party: string,
  kind: Postal['kind'],
  courier: string,
  internal: string,
): Postal {
  return {
    id,
    branch_id: BRANCH,
    direction,
    date,
    party,
    address: '',
    kind,
    courier,
    reference_no: '',
    subject: '',
    internal_party: internal,
    handed_over_at: null,
    handed_over_to: '',
    notes: '',
  };
}

function call(
  id: string,
  direction: Call['direction'],
  at: string,
  name: string,
  purpose: Call['purpose'],
  followUp: string | null,
  followedUp: string | null,
): Call {
  return {
    id,
    branch_id: BRANCH,
    direction,
    called_at: at,
    name,
    phone: '',
    purpose,
    notes: '',
    duration_minutes: null,
    follow_up_on: followUp,
    followed_up_at: followedUp,
    follow_up_due: false,
  };
}
