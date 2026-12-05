/** School events (M15, 4.10a, D068). */

export type EventType =
  'sports_day' | 'cultural' | 'trip' | 'competition' | 'ceremony' | 'meeting' | 'other';
export type EventStatus = 'planned' | 'completed' | 'cancelled';
export type Consent = 'pending' | 'given' | 'declined';

export const EVENT_TYPES: [EventType, string][] = [
  ['sports_day', 'Sports day'],
  ['cultural', 'Cultural'],
  ['trip', 'Trip'],
  ['competition', 'Competition'],
  ['ceremony', 'Ceremony'],
  ['meeting', 'Meeting'],
  ['other', 'Other'],
];

export const eventTypeLabel = (t: string): string => EVENT_TYPES.find((x) => x[0] === t)?.[1] ?? t;

export const STATUS_LABEL: Record<EventStatus, string> = {
  planned: 'Planned',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const statusTone = (s: EventStatus): 'info' | 'success' | 'neutral' =>
  s === 'planned' ? 'info' : s === 'completed' ? 'success' : 'neutral';

export const CONSENT_LABEL: Record<Consent, string> = {
  pending: 'Waiting',
  given: 'Given',
  declined: 'Declined',
};

export const consentTone = (c: Consent): 'warning' | 'success' | 'danger' =>
  c === 'pending' ? 'warning' : c === 'given' ? 'success' : 'danger';

/** "2026-12-19T09:00" (a datetime-local value) from an ISO time, in the browser's zone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** An ISO time from a datetime-local value; null when empty or invalid. */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface SchoolEvent {
  id: string;
  branch_id: string;
  academic_year_id: string;
  year_name: string;
  title: string;
  type: EventType;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  organiser_employee_id: string | null;
  organiser_name: string;
  budget_minor: number | null;
  spent_minor: number;
  over_budget: boolean;
  requires_consent: boolean;
  consent_note: string;
  consent_due: string | null;
  consent_requested_at: string | null;
  consent: { given: number; declined: number; pending: number };
  status: EventStatus;
  student_count: number;
  staff_count: number;
  photo_count: number;
  can_manage: boolean;
  created_at: string;
}

export interface EventInput {
  academic_year_id: string;
  title: string;
  type: EventType;
  description: string | null;
  venue: string | null;
  starts_at: string;
  ends_at: string;
  organiser_employee_id: string | null;
  budget_minor: number | null;
  requires_consent: boolean;
  consent_note: string | null;
  consent_due: string | null;
}

export interface Participant {
  id: string;
  kind: 'student' | 'staff';
  student_id: string | null;
  employee_id: string | null;
  name: string;
  code: string;
  detail: string;
  role: string;
  consent_status: Consent | null;
  consent_at: string | null;
  consent_note: string;
  consent_by_name: string;
}

export interface ParticipantsInput {
  student_ids: string[];
  section_ids: string[];
  employee_ids: string[];
  role: string | null;
}

export interface Expense {
  id: string;
  description: string;
  amount_minor: number;
  spent_on: string;
  created_by_name: string;
  created_at: string;
}

export interface ExpenseInput {
  description: string;
  amount_minor: number;
  spent_on: string;
}

export interface Photo {
  id: string;
  file_id: string;
  caption: string;
  shared: boolean;
  url: string;
  expires_at: string | null;
  created_at: string;
}

export interface MyEvent {
  id: string;
  title: string;
  type: EventType;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  status: EventStatus;
  role: string;
  requires_consent: boolean;
  consent_note: string;
  consent_due: string | null;
  consent_status: Consent | null;
  my_note: string;
  can_answer: boolean;
  photo_count: number;
}

export interface EventFilter {
  when: 'upcoming' | 'past' | 'all';
  type: string;
  status: string;
  q: string;
  mine: boolean;
}

export interface SectionOption {
  id: string;
  name: string;
}
