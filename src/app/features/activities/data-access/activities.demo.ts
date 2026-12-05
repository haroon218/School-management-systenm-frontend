import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  Activity,
  ActivityFilter,
  ActivityInput,
  Child,
  JoinInput,
  Member,
  Membership,
  Person,
} from './activities.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

export const STUDENTS: Person[] = [
  { id: 'stu-1', name: 'Ahmed Khan', code: 'GGS-01000', detail: 'Class 1 A' },
  { id: 'stu-2', name: 'Noor Malik', code: 'GGS-01001', detail: 'Class 1 A' },
  { id: 'stu-3', name: 'Hamza Qureshi', code: 'GGS-01002', detail: 'Class 2 A' },
  { id: 'stu-4', name: 'Inaya Qureshi', code: 'GGS-01003', detail: 'Class 2 B' },
];

export const STAFF: Person[] = [
  { id: 'emp-1', name: 'Bilal Ahmed', code: 'EMP-001', detail: 'PE teacher' },
  { id: 'emp-2', name: 'Sana Iqbal', code: 'EMP-002', detail: 'Science teacher' },
];

interface Row extends Activity {
  members: Member[];
}

/** In-memory clubs for the demo workspace (mirrors D067's rules). */
export class ActivitiesDemoBackend {
  private seq = 100;
  private invoiceSeq = 500;
  private billed = new Set<string>();
  private rows: Row[] = [
    this.make(
      'ac-1',
      'Football',
      'sport',
      'emp-1',
      'Main ground',
      [
        { weekday: 2, start: '15:00', end: '16:30' },
        { weekday: 4, start: '15:00', end: '16:30' },
      ],
      20,
      150000,
    ),
    this.make(
      'ac-2',
      'Robotics',
      'club',
      'emp-2',
      'Lab 2',
      [{ weekday: 3, start: '14:30', end: '15:30' }],
      12,
      0,
    ),
  ];

  constructor() {
    const fc = this.rows[0];
    fc.members = [
      this.member('m-1', 'stu-1', 'Captain', 'INV-00440'),
      this.member('m-2', 'stu-3', 'Player', 'INV-00441'),
    ];
    this.billed.add('ac-1/stu-1').add('ac-1/stu-3');
    this.rows[1].members = [this.member('m-3', 'stu-2', '', '')];
  }

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter(
      (s) => s.name.toLowerCase().includes(t) || s.code.toLowerCase().includes(t),
    );
  }

  employees(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STAFF.filter((s) => s.name.toLowerCase().includes(t));
  }

  list(f: ActivityFilter): Activity[] {
    const t = f.q.trim().toLowerCase();
    return this.rows
      .filter((a) => f.archived || a.status === 'active')
      .filter((a) => !f.type || a.type === f.type)
      .filter((a) => !f.mine || a.incharge_employee_id === 'emp-1')
      .filter((a) => !t || [a.name, a.incharge_name].some((x) => x.toLowerCase().includes(t)))
      .map((a) => this.view(a))
      .sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name));
  }

  get(id: string): Activity {
    return this.view(this.row(id));
  }

  create(i: ActivityInput): Activity {
    this.checkName(i.name);
    const a = this.make(
      `ac-${++this.seq}`,
      i.name.trim(),
      i.type,
      i.incharge_employee_id,
      i.venue ?? '',
      i.schedule,
      i.capacity,
      i.fee_minor,
    );
    a.description = i.description ?? '';
    this.rows.push(a);
    return this.view(a);
  }

  update(id: string, i: ActivityInput): Activity {
    const a = this.row(id);
    if (a.status === 'archived')
      throw fail(422, 'activity_archived', 'The activity is archived; restore it first.');
    this.checkName(i.name, id);
    const current = a.members.filter((m) => !m.left_on).length;
    if (i.capacity !== null && i.capacity < current)
      throw fail(
        422,
        'capacity_below_members',
        'The capacity can’t be below the current number of members.',
      );
    const staff = STAFF.find((s) => s.id === i.incharge_employee_id);
    Object.assign(a, {
      name: i.name.trim(),
      type: i.type,
      description: i.description ?? '',
      incharge_employee_id: i.incharge_employee_id,
      incharge_name: staff?.name ?? '',
      venue: i.venue ?? '',
      schedule: i.schedule,
      capacity: i.capacity,
      fee_minor: i.fee_minor,
    });
    return this.view(a);
  }

  setArchived(id: string, archived: boolean): Activity {
    const a = this.row(id);
    a.status = archived ? 'archived' : 'active';
    return this.view(a);
  }

  remove(id: string): void {
    const a = this.row(id);
    if (a.members.length)
      throw fail(422, 'has_members', 'The activity has had members, so archive it instead.');
    this.rows = this.rows.filter((x) => x.id !== id);
  }

  members(id: string, former: boolean): Member[] {
    return this.row(id)
      .members.filter((m) => former || !m.left_on)
      .sort(
        (a, b) =>
          (a.left_on ? 1 : 0) - (b.left_on ? 1 : 0) || a.student_name.localeCompare(b.student_name),
      );
  }

  join(id: string, i: JoinInput): { added: number; billed: number } {
    const a = this.row(id);
    if (a.status === 'archived')
      throw fail(422, 'activity_archived', 'The activity is archived; restore it first.');
    const ids = [...new Set(i.student_ids)];
    const current = a.members.filter((m) => !m.left_on);
    if (a.capacity !== null && current.length + ids.length > a.capacity)
      throw fail(422, 'activity_full', 'The activity is full.');
    if (ids.some((sid) => current.some((m) => m.student_id === sid)))
      throw fail(409, 'already_member', 'The student is already a member.');
    let billed = 0;
    for (const sid of ids) {
      let invoice = '';
      if (a.fee_minor > 0 && !i.waive_fee && !this.billed.has(`${id}/${sid}`)) {
        this.billed.add(`${id}/${sid}`);
        invoice = `INV-00${++this.invoiceSeq}`;
        billed++;
      }
      a.members.push(this.member(`m-${++this.seq}`, sid, i.role ?? '', invoice));
    }
    return { added: ids.length, billed };
  }

  setRole(memberId: string, role: string | null): void {
    this.find(memberId).role = role ?? '';
  }

  leave(memberId: string): void {
    const m = this.find(memberId);
    if (m.left_on) throw fail(422, 'already_left', 'The student has already left.');
    m.left_on = todayIso();
  }

  removeMember(memberId: string): void {
    const m = this.find(memberId);
    if (m.invoice_id)
      throw fail(
        422,
        'member_billed',
        'The student was billed for this activity; mark them as left instead.',
      );
    for (const a of this.rows) a.members = a.members.filter((x) => x.id !== memberId);
  }

  myChildren(): Child[] {
    return [{ student_id: 'stu-1', full_name: 'Ahmed Khan' }];
  }

  myActivities(id: string): Membership[] {
    if (!this.myChildren().some((c) => c.student_id === id))
      throw fail(404, 'not_found', 'Student not found.');
    return this.rows
      .filter((a) => a.status === 'active')
      .flatMap((a) =>
        a.members
          .filter((m) => m.student_id === id && !m.left_on)
          .map((m) => ({
            activity_id: a.id,
            member_id: m.id,
            name: a.name,
            type: a.type,
            venue: a.venue,
            schedule: a.schedule,
            incharge_name: a.incharge_name,
            year_name: a.year_name,
            role: m.role,
            joined_on: m.joined_on,
          })),
      );
  }

  private checkName(name: string, except?: string): void {
    if (!name.trim()) throw fail(422, 'validation_failed', 'Enter a name.');
    if (
      this.rows.some((a) => a.id !== except && a.name.toLowerCase() === name.trim().toLowerCase())
    )
      throw fail(409, 'duplicate_name', 'An activity with this name already exists for the year.');
  }

  private view(a: Row): Activity {
    const { members, ...rest } = a;
    return { ...rest, member_count: members.filter((m) => !m.left_on).length };
  }

  private row(id: string): Row {
    const a = this.rows.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Activity not found.');
    return a;
  }

  private find(memberId: string): Member {
    for (const a of this.rows) {
      const m = a.members.find((x) => x.id === memberId);
      if (m) return m;
    }
    throw fail(404, 'not_found', 'Member not found.');
  }

  private member(id: string, studentId: string, role: string, invoice: string): Member {
    const s = STUDENTS.find((x) => x.id === studentId);
    if (!s)
      throw fail(
        422,
        'not_enrolled',
        'The student isn’t enrolled at this branch in the activity’s year.',
      );
    return {
      id,
      student_id: s.id,
      student_name: s.name,
      admission_no: s.code,
      class_name: s.detail,
      role,
      joined_on: todayIso(),
      left_on: null,
      invoice_id: invoice ? `inv-${invoice}` : null,
      invoice_no: invoice,
    };
  }

  private make(
    id: string,
    name: string,
    type: Activity['type'],
    incharge: string | null,
    venue: string,
    schedule: Activity['schedule'],
    capacity: number | null,
    fee: number,
  ): Row {
    return {
      id,
      branch_id: 'b-main',
      academic_year_id: 'ay-1',
      year_name: '2026-27',
      name,
      type,
      description: '',
      incharge_employee_id: incharge,
      incharge_name: STAFF.find((s) => s.id === incharge)?.name ?? '',
      venue,
      schedule,
      capacity,
      fee_minor: fee,
      status: 'active',
      member_count: 0,
      can_manage_members: true,
      created_at: new Date().toISOString(),
      members: [],
    };
  }
}
