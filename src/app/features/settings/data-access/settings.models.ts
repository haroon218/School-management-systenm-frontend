/** Mirrors backend `school` DTOs (internal/modules/school/dto.go). Dates are YYYY-MM-DD. */

export interface Address {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
}

export interface Contact {
  phone?: string;
  email?: string;
  website?: string;
  address?: Address;
}

export interface SchoolProfile {
  id: string;
  slug: string;
  name: string;
  legal_name: string | null;
  status: string;
  country: string;
  currency: string;
  timezone: string;
  locale: string;
  brand_hue: number | null;
  logo_file_id: string | null;
  registration_no: string | null;
  affiliation: string | null;
  motto: string | null;
  contact: Contact | null;
  trial_ends_at: string | null;
  plan: { code: string; name: string; limits: Record<string, number> | null };
}

export interface ProfileUpdate {
  name?: string;
  legal_name?: string;
  timezone?: string;
  locale?: string;
  brand_hue?: number;
  registration_no?: string;
  affiliation?: string;
  motto?: string;
  contact?: Contact;
  /** "" removes the logo. */
  logo_file_id?: string;
}

export type BranchStatus = 'active' | 'inactive';

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: Address | null;
  phone: string | null;
  email: string | null;
  is_main: boolean;
  status: BranchStatus;
  created_at: string;
}

export interface BranchInput {
  name: string;
  code: string;
  phone?: string | null;
  email?: string | null;
  address?: Address;
  status?: BranchStatus;
}

export type YearStatus = 'planned' | 'active' | 'closed';

export interface Term {
  id?: string;
  name: string;
  sequence?: number;
  start_date: string;
  end_date: string;
}

export interface AcademicYear {
  id: string;
  branch_id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: YearStatus;
  terms: Term[];
  created_at: string;
}

export interface YearInput {
  branch_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

/** Locales offered in the profile form (BCP 47). */
export const LOCALES = [
  { value: 'en-PK', label: 'English (Pakistan)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-AE', label: 'English (UAE)' },
  { value: 'ur-PK', label: 'Urdu (Pakistan)' },
  { value: 'ar-SA', label: 'Arabic (Saudi Arabia)' },
];

/** Brand hue presets for the colour picker (OKLCH hue degrees). */
export const HUE_PRESETS = [
  { hue: 255, label: 'Blue' },
  { hue: 200, label: 'Sky' },
  { hue: 165, label: 'Teal' },
  { hue: 145, label: 'Green' },
  { hue: 75, label: 'Amber' },
  { hue: 30, label: 'Orange' },
  { hue: 15, label: 'Red' },
  { hue: 350, label: 'Rose' },
  { hue: 300, label: 'Purple' },
  { hue: 275, label: 'Indigo' },
];

/** Whole days from a to b (YYYY-MM-DD, b exclusive), timezone-proof. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

/** Share of the year elapsed on `today` (0–100), for the progress bar. */
export function yearProgress(
  y: Pick<AcademicYear, 'start_date' | 'end_date'>,
  today: string,
): number {
  const total = daysBetween(y.start_date, y.end_date) + 1;
  const done = daysBetween(y.start_date, today) + 1;
  return Math.max(0, Math.min(100, Math.round((100 * done) / total)));
}

export interface TermProblem {
  index: number;
  message: string;
}

/** Client-side checks mirroring the backend: dates in order, inside the year, no overlap. */
export function checkTerms(
  terms: Term[],
  year: Pick<AcademicYear, 'start_date' | 'end_date'>,
): TermProblem[] {
  const out: TermProblem[] = [];
  terms.forEach((t, i) => {
    if (!t.name.trim()) out.push({ index: i, message: 'Name the term.' });
    else if (!t.start_date || !t.end_date) out.push({ index: i, message: 'Pick both dates.' });
    else if (t.end_date < t.start_date) out.push({ index: i, message: 'Ends before it starts.' });
    else if (t.start_date < year.start_date || t.end_date > year.end_date)
      out.push({ index: i, message: 'Must fall within the academic year.' });
  });
  const sorted = terms
    .map((t, i) => ({ ...t, i }))
    .filter((t) => t.start_date && t.end_date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  for (let k = 1; k < sorted.length; k++) {
    if (sorted[k].start_date <= sorted[k - 1].end_date) {
      out.push({
        index: sorted[k].i,
        message: `Overlaps “${sorted[k - 1].name || 'another term'}”.`,
      });
    }
  }
  return out;
}

/** IANA zones the browser knows (plus "UTC", which browsers omit from the canonical list). */
export function timeZones(): string[] {
  let zones: string[];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = ['Asia/Karachi', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Riyadh', 'Europe/London'];
  }
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}
