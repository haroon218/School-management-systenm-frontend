import { toProblem } from '../../../core/http/api.models';
import { problemMessage } from '../../../core/http/problem';

export type Severity = 'minor' | 'moderate' | 'major';
export type IncidentStatus = 'open' | 'resolved';
export type ActionKind =
  'warning' | 'detention' | 'parent_meeting' | 'community_service' | 'suspension' | 'other';

export const CATEGORIES: [string, string][] = [
  ['bullying', 'Bullying'],
  ['fighting', 'Fighting'],
  ['disruption', 'Disrupting class'],
  ['disrespect', 'Disrespect'],
  ['dishonesty', 'Cheating or dishonesty'],
  ['truancy', 'Truancy'],
  ['uniform', 'Uniform'],
  ['property', 'Damage to property'],
  ['devices', 'Phones and devices'],
  ['other', 'Other'],
];

export const SEVERITIES: [Severity, string][] = [
  ['minor', 'Minor'],
  ['moderate', 'Moderate'],
  ['major', 'Major'],
];

export const ACTIONS: [ActionKind, string][] = [
  ['warning', 'Warning'],
  ['detention', 'Detention'],
  ['parent_meeting', 'Parent meeting'],
  ['community_service', 'Community service'],
  ['suspension', 'Suspension'],
  ['other', 'Other'],
];

/** Quick picks for the award drawer. */
export const POINT_CHOICES = [5, 3, 2, 1, -1, -2, -3, -5];

export const label = (list: [string, string][], v: string): string =>
  list.find((x) => x[0] === v)?.[1] ?? v;

export const severityTone = (s: string): 'neutral' | 'warning' | 'danger' =>
  s === 'major' ? 'danger' : s === 'moderate' ? 'warning' : 'neutral';

/** "+3" / "−2" with a real minus sign. */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export interface IncidentAction {
  id: string;
  action: ActionKind;
  details: string;
  starts_on: string | null;
  ends_on: string | null;
  taken_by_name?: string;
  created_at: string;
}

export interface Incident {
  id: string;
  branch_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  occurred_at: string;
  category: string;
  severity: Severity;
  location: string;
  description: string;
  witnesses?: string;
  status: IncidentStatus;
  resolution: string;
  resolved_at: string | null;
  guardian_notified_at: string | null;
  reported_by_name?: string;
  action_count: number;
  actions?: IncidentAction[];
  created_at: string;
}

export interface IncidentInput {
  student_id: string;
  category: string;
  severity: Severity;
  location: string | null;
  description: string;
  witnesses: string | null;
  notify_guardian?: boolean;
}

export interface ActionInput {
  action: ActionKind;
  details: string | null;
  starts_on: string | null;
  ends_on: string | null;
}

export interface IncidentFilter {
  status: string;
  severity: string;
  q: string;
}

export interface PointsEntry {
  id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  points: number;
  reason: string;
  awarded_on: string;
  awarded_by_name?: string;
  can_remove: boolean;
  created_at: string;
}

export interface Totals {
  merits: number;
  demerits: number;
  net: number;
}

export interface BoardRow extends Totals {
  student_id: string;
  name: string;
  admission_no: string;
  class_name: string;
  section_name: string;
}

export interface AwardInput {
  student_ids: string[];
  points: number;
  reason: string;
}

export interface Behaviour {
  student: { id: string; name: string; admission_no: string; class_name: string };
  totals: Totals;
  points: PointsEntry[];
  incidents: Incident[];
}

export interface Person {
  id: string;
  name: string;
  code: string;
  detail: string;
}

export interface ClassOption {
  id: string;
  name: string;
}

export interface Child {
  student_id: string;
  full_name: string;
}

export function bError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { fallback: fallback });
}
