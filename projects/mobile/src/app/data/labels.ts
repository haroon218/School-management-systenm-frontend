import type { AttendanceStatus, InvoiceStatus, ResultOutcome, WorkStatus } from './family.models';

/** Ionic colour names used for status badges. */
export type Tone = 'success' | 'warning' | 'danger' | 'medium' | 'primary';

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'medium' },
  issued: { label: 'Due', tone: 'primary' },
  partially_paid: { label: 'Part paid', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  overdue: { label: 'Overdue', tone: 'danger' },
  void: { label: 'Cancelled', tone: 'medium' },
};

export const ATTENDANCE: Record<AttendanceStatus, { label: string; tone: Tone }> = {
  present: { label: 'Present', tone: 'success' },
  absent: { label: 'Absent', tone: 'danger' },
  late: { label: 'Late', tone: 'warning' },
  half_day: { label: 'Half day', tone: 'warning' },
  leave: { label: 'On leave', tone: 'medium' },
  excused: { label: 'Excused', tone: 'medium' },
};

export const PAY_MODE: Record<string, string> = {
  cash: 'Cash',
  cheque: 'Cheque',
  bank_deposit: 'Bank deposit',
  bank_transfer: 'Bank transfer',
  card: 'Card',
  online: 'Online',
  wallet: 'Wallet',
  adjustment: 'Adjustment',
};

/** Whether an open invoice is past its due date (`today` as YYYY-MM-DD). */
export function isOverdue(
  i: { balance_minor: number; due_date: string; status: InvoiceStatus },
  today: string,
): boolean {
  return i.status !== 'void' && i.balance_minor > 0 && i.due_date < today;
}

/** The invoice's status as a family should read it: an unpaid one past its date is overdue. */
export function invoiceState(
  i: { balance_minor: number; due_date: string; status: InvoiceStatus },
  today: string,
): InvoiceStatus {
  return isOverdue(i, today) ? 'overdue' : i.status;
}

/** Today in the device's time zone as YYYY-MM-DD. */
export function todayISO(now = new Date()): string {
  return ymd(now);
}

export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "December 2026" for "2026-12". */
export function monthLabel(month: string, locale = 'en-GB'): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

/** The month before or after "YYYY-MM". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const OUTCOME: Record<ResultOutcome, { label: string; tone: Tone }> = {
  pass: { label: 'Passed', tone: 'success' },
  fail: { label: 'Not passed', tone: 'danger' },
  compartment: { label: 'Re-sit', tone: 'warning' },
  withheld: { label: 'Withheld', tone: 'medium' },
};

export const WORK_STATUS: Record<WorkStatus, { label: string; tone: Tone }> = {
  pending: { label: 'To do', tone: 'primary' },
  missing: { label: 'Missing', tone: 'danger' },
  submitted: { label: 'Handed in', tone: 'success' },
  late: { label: 'Handed in late', tone: 'warning' },
  graded: { label: 'Marked', tone: 'success' },
  returned: { label: 'Returned', tone: 'warning' },
};

/** How each kind of school event looks. */
export const EVENT_TYPE: Record<string, { label: string; icon: string; tone: string }> = {
  trip: { label: 'Trip', icon: 'bus-outline', tone: 'tone-info' },
  sports_day: { label: 'Sports', icon: 'trophy-outline', tone: 'tone-success' },
  cultural: { label: 'Cultural', icon: 'sparkles-outline', tone: 'tone-pink' },
  competition: { label: 'Competition', icon: 'ribbon-outline', tone: 'tone-warning' },
  ceremony: { label: 'Ceremony', icon: 'school-outline', tone: 'tone-primary' },
  meeting: { label: 'Meeting', icon: 'chatbubbles-outline', tone: 'tone-teal' },
  other: { label: 'Event', icon: 'calendar-outline', tone: 'tone-medium' },
};

export function eventType(t: string) {
  return EVENT_TYPE[t] ?? EVENT_TYPE['other'];
}

/** What a parent still has to do about an event's consent. */
export function consentState(e: {
  requires_consent: boolean;
  consent_status: 'pending' | 'given' | 'declined' | null;
  can_answer: boolean;
}): { label: string; tone: string } | null {
  if (!e.requires_consent) return null;
  if (e.consent_status === 'given') return { label: 'Consent given', tone: 'tone-success' };
  if (e.consent_status === 'declined') return { label: 'Not going', tone: 'tone-medium' };
  return e.can_answer
    ? { label: 'Consent needed', tone: 'tone-warning' }
    : { label: 'No answer given', tone: 'tone-medium' };
}
