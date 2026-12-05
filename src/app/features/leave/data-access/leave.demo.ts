import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  EmployeeRef,
  LeaveApply,
  LeaveBalance,
  LeaveFilter,
  LeaveRequest,
  LeaveType,
  LeaveTypeInput,
  MyLeave,
  Page,
} from './leave.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

/** Same names and ids as the staff demo; the demo user (Sana Malik, principal) is emp-9. */
const NAMES = [
  'Ayesha Khan',
  'Bilal Ahmed',
  'Fatima Noor',
  'Hamza Raza',
  'Mariam Siddiqui',
  'Usman Tariq',
  'Zainab Ali',
  'Omar Farooq',
  'Sana Malik',
  'Kashif Iqbal',
  'Nadia Hussain',
  'Rashid Mehmood',
  'Imtiaz Ali',
  'Sadia Parveen',
];
export const DEMO_EMPLOYEES: EmployeeRef[] = NAMES.map((full_name, i) => ({
  id: `emp-${i + 1}`,
  full_name,
  employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
}));
const ME = 'emp-9';

let seq = 500;
const nid = (p: string) => `${p}-${++seq}`;

/** Sundays are the only weekly off in the demo calendar. */
function workingDays(from: string, to: string): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1))
    if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) n++;
  return n;
}

/** In-memory leave API for demo mode; follows the backend rules (D047). */
export class LeaveDemoBackend {
  private types: LeaveType[] = [
    ['lt-cl', 'Casual leave', 'CL', 10, true, 0],
    ['lt-sl', 'Sick leave', 'SL', 8, true, 0],
    ['lt-al', 'Annual leave', 'AL', 14, true, 7],
    ['lt-ul', 'Unpaid leave', 'UL', 0, false, 0],
  ].map(([id, name, code, quota, paid, carry], i) => ({
    id: id as string,
    name: name as string,
    code: code as string,
    yearly_quota: quota as number,
    is_paid: paid as boolean,
    carry_forward_max: carry as number,
    applies_to: 'all',
    is_active: true,
    sort: i + 1,
  }));
  /** key: employee|type|year */
  private balances = new Map<string, { allocated: number; carried: number; used: number }>();
  private requests: LeaveRequest[] = [];

  constructor() {
    const today = todayIso();
    const seed: [string, string, number, number, LeaveRequest['status'], string][] = [
      ['emp-3', 'lt-sl', 2, 3, 'pending', 'Fever, doctor advised rest'],
      ['emp-6', 'lt-cl', 6, 6, 'pending', 'Sister’s wedding'],
      ['emp-11', 'lt-al', 14, 19, 'pending', 'Family trip to Murree'],
      ['emp-1', 'lt-cl', -12, -11, 'approved', 'Personal work'],
      ['emp-4', 'lt-ul', -25, -21, 'rejected', 'Extended travel'],
      [ME, 'lt-cl', -40, -40, 'approved', 'Bank and passport office'],
    ];
    for (const [emp, type, a, b, status, reason] of seed) {
      const r = this.make(emp, type, addDays(today, a), addDays(today, b), false, reason, false);
      r.status = status;
      if (status !== 'pending') {
        r.approver_name = 'Sana Malik';
        r.decided_at = new Date().toISOString();
        r.decision_note = status === 'rejected' ? 'Exams are on in that week.' : null;
      }
      if (status === 'approved') this.bal(emp, type, +r.from_date.slice(0, 4)).used += r.days;
      this.requests.unshift(r);
    }
  }

  employees(): EmployeeRef[] {
    return DEMO_EMPLOYEES;
  }

  listTypes(): LeaveType[] {
    return [...this.types].sort((a, b) => a.sort - b.sort);
  }

  saveType(id: string | null, input: LeaveTypeInput): LeaveType {
    const code = (input.code || input.name.slice(0, 3)).toUpperCase();
    if (this.types.some((t) => t.code === code && t.id !== id))
      throw fail(409, 'leave_type_code_taken', 'Another leave type already uses this code.');
    if (id) {
      const t = this.types.find((x) => x.id === id);
      if (!t) throw fail(404, 'not_found', 'Leave type not found.');
      Object.assign(t, { ...input, code });
      return t;
    }
    const t: LeaveType = {
      id: nid('lt'),
      applies_to: 'all',
      sort: input.sort ?? this.types.length + 1,
      ...input,
      code,
    };
    this.types.push(t);
    return t;
  }

  my(year: number): MyLeave {
    return {
      employee_id: ME,
      employee_name: 'Sana Malik',
      year,
      balances: this.balancesFor(ME, year),
      requests: this.requests.filter(
        (r) => r.employee_id === ME && +r.from_date.slice(0, 4) === year,
      ),
    };
  }

  balancesFor(emp: string, year: number): LeaveBalance[] {
    return this.listTypes()
      .filter((t) => t.is_active || this.balances.has(`${emp}|${t.id}|${year}`))
      .map((t) => {
        const b = this.bal(emp, t.id, year);
        const pending = this.requests
          .filter(
            (r) =>
              r.employee_id === emp &&
              r.leave_type_id === t.id &&
              r.status === 'pending' &&
              +r.from_date.slice(0, 4) === year,
          )
          .reduce((n, r) => n + r.days, 0);
        return {
          leave_type_id: t.id,
          name: t.name,
          code: t.code,
          is_paid: t.is_paid,
          ...b,
          pending,
          remaining: t.is_paid ? b.allocated + b.carried - b.used - pending : null,
        };
      });
  }

  setBalance(
    emp: string,
    type: string,
    year: number,
    allocated: number,
    carried: number,
  ): LeaveBalance {
    Object.assign(this.bal(emp, type, year), { allocated, carried });
    return this.balancesFor(emp, year).find((b) => b.leave_type_id === type)!;
  }

  list(f: LeaveFilter): Page<LeaveRequest> {
    const items = this.requests.filter(
      (r) =>
        (!f.status || r.status === f.status) &&
        (!f.employee_id || r.employee_id === f.employee_id) &&
        (!f.from || r.to_date >= f.from) &&
        (!f.to || r.from_date <= f.to),
    );
    return { items, next_cursor: null };
  }

  apply(input: LeaveApply, onBehalf: boolean): LeaveRequest {
    const emp = onBehalf ? input.employee_id! : ME;
    const t = this.types.find((x) => x.id === input.leave_type_id);
    if (!t) throw fail(404, 'not_found', 'Leave type not found.');
    if (!t.is_active) throw fail(422, 'leave_type_inactive', 'That leave type isn’t in use.');
    if (input.to_date < input.from_date)
      throw fail(422, 'validation_failed', 'The end date is before the start date.');
    if (input.half_day && input.from_date !== input.to_date)
      throw fail(422, 'validation_failed', 'A half day covers a single date.');
    if (input.from_date.slice(0, 4) !== input.to_date.slice(0, 4))
      throw fail(422, 'validation_failed', 'Leave can’t cross into another year; split it in two.');
    const r = this.make(
      emp,
      t.id,
      input.from_date,
      input.to_date,
      input.half_day,
      input.reason ?? '',
      onBehalf,
    );
    if (!r.days) throw fail(422, 'no_working_days', 'Those dates are all weekly offs or holidays.');
    if (
      this.requests.some(
        (x) =>
          x.employee_id === emp &&
          (x.status === 'pending' || x.status === 'approved') &&
          x.from_date <= r.to_date &&
          x.to_date >= r.from_date,
      )
    )
      throw fail(409, 'leave_overlap', 'This overlaps another pending or approved leave.');
    const bal = this.balancesFor(emp, +r.from_date.slice(0, 4)).find(
      (b) => b.leave_type_id === t.id,
    )!;
    if (bal.remaining !== null && bal.remaining < r.days)
      throw fail(409, 'insufficient_balance', 'Not enough leave left of this type.');
    this.requests.unshift(r);
    return r;
  }

  decide(id: string, approve: boolean, note?: string): LeaveRequest {
    const r = this.find(id);
    if (r.employee_id === ME)
      throw fail(403, 'own_request', 'You can’t approve or reject your own leave.');
    if (r.status !== 'pending')
      throw fail(409, 'leave_not_pending', 'Only pending requests can be approved or rejected.');
    r.status = approve ? 'approved' : 'rejected';
    r.approver_name = 'Sana Malik';
    r.decided_at = new Date().toISOString();
    r.decision_note = note || null;
    if (approve) this.bal(r.employee_id, r.leave_type_id, +r.from_date.slice(0, 4)).used += r.days;
    return r;
  }

  cancel(id: string): LeaveRequest {
    const r = this.find(id);
    if (r.status !== 'pending' && r.status !== 'approved')
      throw fail(409, 'leave_not_cancellable', 'This leave can no longer be cancelled.');
    if (r.status === 'approved')
      this.bal(r.employee_id, r.leave_type_id, +r.from_date.slice(0, 4)).used -= r.days;
    r.status = 'cancelled';
    return r;
  }

  private find(id: string): LeaveRequest {
    const r = this.requests.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Leave request not found.');
    return r;
  }

  private bal(emp: string, type: string, year: number) {
    const key = `${emp}|${type}|${year}`;
    let b = this.balances.get(key);
    if (!b) {
      const t = this.types.find((x) => x.id === type)!;
      b = { allocated: t.yearly_quota, carried: 0, used: 0 };
      this.balances.set(key, b);
    }
    return b;
  }

  private make(
    emp: string,
    type: string,
    from: string,
    to: string,
    half: boolean,
    reason: string,
    byMe: boolean,
  ): LeaveRequest {
    const e = DEMO_EMPLOYEES.find((x) => x.id === emp)!;
    const t = this.types.find((x) => x.id === type)!;
    const days = workingDays(from, to);
    return {
      id: nid('lr'),
      branch_id: 'b-main',
      employee_id: emp,
      employee_name: e.full_name,
      employee_code: e.employee_code,
      leave_type_id: t.id,
      type_name: t.name,
      type_code: t.code,
      is_paid: t.is_paid,
      from_date: from,
      to_date: to,
      half_day: half,
      days: half && days ? 0.5 : days,
      reason,
      status: 'pending',
      approver_id: null,
      decided_at: null,
      decision_note: null,
      requested_by_me: byMe || emp === ME,
      mine: emp === ME,
      created_at: new Date().toISOString(),
    };
  }
}
