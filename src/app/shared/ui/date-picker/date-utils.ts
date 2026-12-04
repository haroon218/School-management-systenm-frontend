/**
 * Calendar-date helpers on 'YYYY-MM-DD' strings (the API's date format). Dates are handled as UTC midnight so
 * time zones and DST never shift a day.
 */
export type IsoDate = string;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

export function toDate(iso: IsoDate): Date {
  const [, y, m, d] = ISO.exec(iso)!;
  return new Date(Date.UTC(+y, +m - 1, +d));
}

export function toIso(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

export function isValidIso(v: string | null | undefined): v is IsoDate {
  if (!v) return false;
  const m = ISO.exec(v);
  if (!m) return false;
  return toIso(toDate(v)) === v; // rejects 2026-02-30
}

/** Parses what people type: 2026-12-04, 4/12/2026, 04-12-2026 (day first). Returns null if invalid. */
export function parseDate(text: string): IsoDate | null {
  const t = text.trim();
  if (isValidIso(t)) return t;
  const m = DMY.exec(t);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isValidIso(iso) ? iso : null;
}

export function addDays(iso: IsoDate, n: number): IsoDate {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** Same day n months later, clamped to the month's length (31 Jan + 1 → 28/29 Feb). */
export function addMonths(iso: IsoDate, n: number): IsoDate {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const len = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, len));
  return toIso(d);
}

export function startOfMonth(iso: IsoDate): IsoDate {
  return iso.slice(0, 8) + '01';
}

/** Monday-first 6×7 grid covering the month of `iso`. */
export function monthGrid(iso: IsoDate): IsoDate[] {
  const first = toDate(startOfMonth(iso));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(toIso(first), -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function todayIso(now = new Date()): IsoDate {
  return toIso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

const display = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthTitle = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export const formatDate = (iso: IsoDate) => display.format(toDate(iso));
export const formatMonth = (iso: IsoDate) => monthTitle.format(toDate(iso));
