import type { BadgeTone } from '../../../shared/ui/badge/badge';

/** Days in half-day steps (0.5). */
export type LeaveDays = number;

export interface LeaveType {
  id: string;
  name: string;
  code: string;
  yearly_quota: LeaveDays;
  is_paid: boolean;
  carry_forward_max: LeaveDays;
  applies_to: string;
  is_active: boolean;
  sort: number;
}

export interface LeaveTypeInput {
  name: string;
  code?: string;
  yearly_quota: LeaveDays;
  is_paid: boolean;
  carry_forward_max: LeaveDays;
  is_active: boolean;
  sort?: number;
}

export interface LeaveBalance {
  leave_type_id: string;
  name: string;
  code: string;
  is_paid: boolean;
  allocated: LeaveDays;
  carried: LeaveDays;
  used: LeaveDays;
  pending: LeaveDays;
  /** null for unpaid types (no cap). */
  remaining: LeaveDays | null;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  id: string;
  branch_id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  leave_type_id: string;
  type_name: string;
  type_code: string;
  is_paid: boolean;
  from_date: string;
  to_date: string;
  half_day: boolean;
  days: LeaveDays;
  reason: string;
  status: LeaveStatus;
  approver_id: string | null;
  approver_name?: string;
  decided_at: string | null;
  decision_note: string | null;
  requested_by_me: boolean;
  mine: boolean;
  created_at: string;
}

export interface LeaveApply {
  employee_id?: string;
  leave_type_id: string;
  from_date: string;
  to_date: string;
  half_day: boolean;
  reason?: string;
}

export interface MyLeave {
  employee_id: string;
  employee_name: string;
  year: number;
  balances: LeaveBalance[];
  requests: LeaveRequest[];
}

export interface LeaveFilter {
  status?: LeaveStatus | '';
  employee_id?: string;
  from?: string;
  to?: string;
  cursor?: string;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface EmployeeRef {
  id: string;
  full_name: string;
  employee_code: string;
}

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

/** Friendly messages for the API's leave problem codes. */
export const LEAVE_ERRORS: Record<string, string> = {
  leave_overlap: 'These dates overlap another pending or approved leave.',
  insufficient_balance: 'Not enough leave of this type left for these dates.',
  no_working_days: 'Those dates are all weekly offs or holidays.',
  leave_type_inactive: 'That leave type is no longer in use.',
  no_employee_record: 'Your login isn’t linked to a staff record. Ask HR to link it.',
  own_request: 'You can’t approve or reject your own leave.',
  leave_not_pending: 'This request has already been decided.',
  leave_not_cancellable: 'This leave can no longer be cancelled.',
  leave_type_code_taken: 'Another leave type already uses this code.',
};

/** "1 day", "2.5 days", "½ day". */
export function daysLabel(n: LeaveDays): string {
  if (n === 0.5) return '½ day';
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/** True when the value is a non-negative multiple of 0.5. */
export function isHalfStep(n: unknown): boolean {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && Number.isInteger(n * 2);
}

/** Share of a paid balance already used or pending, 0–100 (for the meter). */
export function usedPct(b: LeaveBalance): number {
  const total = b.allocated + b.carried;
  if (!b.is_paid || total <= 0) return 0;
  return Math.min(100, Math.round(((b.used + b.pending) / total) * 100));
}
