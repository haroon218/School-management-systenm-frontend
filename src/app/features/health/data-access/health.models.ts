import { toProblem } from '../../../core/http/api.models';
import { problemMessage } from '../../../core/http/problem';

export type Outcome = 'returned_to_class' | 'rested' | 'sent_home' | 'referred';

export const OUTCOMES: [Outcome, string][] = [
  ['returned_to_class', 'Back to class'],
  ['rested', 'Rested'],
  ['sent_home', 'Sent home'],
  ['referred', 'Referred to doctor'],
];

export const outcomeLabel = (o: string): string => OUTCOMES.find((x) => x[0] === o)?.[1] ?? o;

export const outcomeTone = (o: string): 'neutral' | 'warning' | 'danger' | 'success' =>
  o === 'sent_home'
    ? 'warning'
    : o === 'referred'
      ? 'danger'
      : o === 'rested'
        ? 'neutral'
        : 'success';

export interface StudentCard {
  id: string;
  name: string;
  admission_no: string;
  class_name: string;
  blood_group: string;
  medical_notes: string;
}

export interface Vaccination {
  id: string;
  vaccine: string;
  dose: string;
  given_on: string;
  notes: string;
}

export interface Visit {
  id: string;
  branch_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  has_alert: boolean;
  visited_at: string;
  complaint: string;
  temperature_dc: number | null;
  treatment: string;
  medication_given: string;
  outcome: Outcome;
  guardian_informed: boolean;
  notes?: string;
  attended_by_name?: string;
}

export interface Health {
  student: StudentCard;
  allergies: string[];
  conditions: string[];
  medications: string;
  dietary_notes: string;
  doctor_name: string;
  doctor_phone: string;
  emergency_notes: string;
  updated_at: string | null;
  vaccinations: Vaccination[];
  visits: Visit[];
}

export interface ProfileInput {
  allergies: string[];
  conditions: string[];
  medications: string | null;
  dietary_notes: string | null;
  doctor_name: string | null;
  doctor_phone: string | null;
  emergency_notes: string | null;
}

export interface VaccinationInput {
  vaccine: string;
  dose: string;
  given_on: string;
  notes: string | null;
}

export interface VisitInput {
  student_id: string;
  complaint: string;
  temperature_dc: number | null;
  treatment: string | null;
  medication_given: string | null;
  outcome: Outcome;
  guardian_informed: boolean;
  notes: string | null;
}

export interface AlertRow {
  student_id: string;
  name: string;
  admission_no: string;
  class_name: string;
  section_name: string;
  allergies: string[];
  conditions: string[];
  medications: string;
}

export interface VisitFilter {
  date: string | null;
  outcome: string;
  q: string;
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

/** "38.2 °C" from tenths of a degree. */
export function temperature(dc: number | null): string {
  if (dc === null) return '';
  return `${Math.floor(dc / 10)}.${dc % 10} °C`;
}

/** Typed "38.2" (or "38,2") → 382 tenths; empty → null; anything else → NaN. */
export function parseTemperature(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d{2}(\.\d)?$/.test(t)) return NaN;
  const [whole, tenth = '0'] = t.split('.');
  return Number(whole) * 10 + Number(tenth);
}

/** A temperature at or above 38.0 °C counts as a fever. */
export const isFever = (dc: number | null): boolean => dc !== null && dc >= 380;

/** "Peanuts, bee stings" → ["Peanuts", "bee stings"], trimmed and de-duplicated. */
export function splitList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}

export function hError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { fallback: fallback });
}
