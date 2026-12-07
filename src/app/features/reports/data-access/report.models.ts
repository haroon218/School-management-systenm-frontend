/** Report catalog (API D092): the server describes each report; this app renders any of them generically. */

export type ParamKind =
  | 'date'
  | 'date_range'
  | 'month'
  | 'select'
  | 'number'
  | 'bool'
  | 'class'
  | 'section'
  | 'exam'
  | 'route'
  | 'department'
  | 'store'
  | 'leave_type';

export type ColumnType =
  'text' | 'number' | 'money' | 'percent' | 'date' | 'datetime' | 'badge' | 'bool';

export interface ReportOption {
  value: string;
  label: string;
  parent?: string;
}

export interface ReportParam {
  key: string;
  label: string;
  kind: ParamKind;
  required: boolean;
  default?: string;
  options?: ReportOption[];
  min?: number;
  max?: number;
  max_days?: number;
  depends_on?: string;
  help?: string;
}

export interface ReportColumn {
  key: string;
  label: string;
  type: ColumnType;
  total?: boolean;
  hidden?: boolean;
}

export interface ReportChart {
  type: 'bar' | 'line';
  x: string;
  y: string[];
}

export interface ReportEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  link?: string;
}

export interface YearRef {
  id: string;
  name: string;
}

export interface ReportDefinition extends ReportEntry {
  needs_year: boolean;
  params: ReportParam[];
  columns: ReportColumn[];
  chart?: ReportChart | null;
  /** Defaults that applied (server-resolved, e.g. this month's dates). */
  values: Record<string, string>;
  year?: YearRef | null;
}

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export interface ReportResult {
  report_id: string;
  title: string;
  columns: ReportColumn[];
  rows: Row[];
  totals?: Record<string, number> | null;
  row_count: number;
  truncated: boolean;
  values: Record<string, string>;
  year?: YearRef | null;
  currency: string;
  timezone: string;
  generated_at: string;
}

export interface ReportView {
  id: string;
  report_id: string;
  name: string;
  params: Record<string, string>;
  shared: boolean;
  mine: boolean;
  owner_name: string;
  created_at: string;
}

export type Values = Record<string, string>;
export type Errors = Record<string, string>;

/** Query keys a parameter uses: a date range is `<key>_from` and `<key>_to`. */
export function paramKeys(p: ReportParam): string[] {
  return p.kind === 'date_range' ? [p.key + '_from', p.key + '_to'] : [p.key];
}

/** The keys a report accepts (its parameters' keys). */
export function allKeys(def: Pick<ReportDefinition, 'params'>): Set<string> {
  return new Set(def.params.flatMap(paramKeys));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function days(from: string, to: string): number {
  return (
    Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000) + 1
  );
}

/**
 * Checks values against the definition the same way the API does, so most mistakes show before a request.
 * Returns errors keyed by query key (`period_to`, `class_id`, …). The server stays the authority.
 */
export function validate(def: Pick<ReportDefinition, 'params'>, v: Values): Errors {
  const e: Errors = {};
  for (const p of def.params) {
    if (p.kind === 'date_range') {
      const [fk, tk] = paramKeys(p);
      const from = v[fk] ?? '';
      const to = v[tk] ?? '';
      if (p.required && !from) e[fk] = 'Choose a start date.';
      else if (from && !validDate(from)) e[fk] = 'Enter a valid date.';
      if (p.required && !to) e[tk] = 'Choose an end date.';
      else if (to && !validDate(to)) e[tk] = 'Enter a valid date.';
      if (!e[fk] && !e[tk] && from && to) {
        if (to < from) e[tk] = 'The end date is before the start date.';
        else if (p.max_days && days(from, to) > p.max_days)
          e[tk] = `Choose at most ${p.max_days} days.`;
      }
      continue;
    }
    const raw = (v[p.key] ?? '').trim();
    if (!raw) {
      if (p.required) e[p.key] = `${p.label} is required.`;
      continue;
    }
    switch (p.kind) {
      case 'date':
        if (!validDate(raw)) e[p.key] = 'Enter a valid date.';
        break;
      case 'month':
        if (!MONTH.test(raw)) e[p.key] = 'Choose a month.';
        break;
      case 'number': {
        const n = Number(raw);
        if (!Number.isInteger(n)) e[p.key] = 'Enter a whole number.';
        else if ((p.min != null && n < p.min) || (p.max != null && n > p.max))
          e[p.key] = `Enter a number from ${p.min ?? 0} to ${p.max ?? n}.`;
        break;
      }
      case 'bool':
        if (raw !== 'true' && raw !== 'false') e[p.key] = 'Choose yes or no.';
        break;
      default:
        if (p.options && !p.options.some((o) => o.value === raw))
          e[p.key] = 'Choose one of the listed options.';
    }
  }
  return e;
}

/** Options of a parameter, narrowed by the parameter it depends on (sections of the chosen class). */
export function optionsFor(p: ReportParam, v: Values): ReportOption[] {
  const opts = p.options ?? [];
  const parent = p.depends_on ? v[p.depends_on] : '';
  return parent ? opts.filter((o) => !o.parent || o.parent === parent) : opts;
}

/** Clears a dependent value that no longer fits its parent (a section of another class). */
export function reconcile(def: Pick<ReportDefinition, 'params'>, v: Values): Values {
  const out = { ...v };
  for (const p of def.params) {
    if (!p.depends_on || !out[p.key]) continue;
    if (!optionsFor(p, out).some((o) => o.value === out[p.key])) delete out[p.key];
  }
  return out;
}

/** Only the report's own, non-empty values. */
export function clean(def: Pick<ReportDefinition, 'params'>, v: Values): Values {
  const keys = allKeys(def);
  return Object.fromEntries(
    Object.entries(v).filter(([k, x]) => keys.has(k) && x != null && x !== ''),
  );
}

/** Rows sorted by a column; empty values last, numbers numerically, text naturally. */
export function sortRows(rows: Row[], key: string | null, dir: 'asc' | 'desc'): Row[] {
  if (!key) return rows;
  const sign = dir === 'asc' ? 1 : -1;
  const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x == null || x === '') return y == null || y === '' ? 0 : 1;
    if (y == null || y === '') return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign;
    return coll.compare(String(x), String(y)) * sign;
  });
}

/** Rows whose text matches every word of the query. */
export function searchRows(rows: Row[], cols: ReportColumn[], q: string): Row[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const text = cols
      .map((c) => r[c.key])
      .filter((x) => x != null)
      .join(' ')
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Sum of a column over rows (for totals of a filtered table). */
export function sumOf(rows: Row[], key: string): number {
  let s = 0;
  for (const r of rows) {
    const x = r[key];
    if (typeof x === 'number') s += x;
  }
  return Math.round(s * 100) / 100;
}

/** "bank_transfer" → "Bank transfer". */
export function humanize(s: string): string {
  const t = s.replace(/_/g, ' ');
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Display alignment of a column. */
export function alignOf(t: ColumnType): 'left' | 'right' {
  return t === 'number' || t === 'money' || t === 'percent' ? 'right' : 'left';
}

/** Category order on the catalog page (unknown categories go last, alphabetically). */
export const CATEGORY_ORDER = [
  'Students',
  'Attendance',
  'Fees',
  'Exams & results',
  'Staff & payroll',
  'Admissions',
  'Finance',
  'Library, transport & hostel',
  'Inventory',
];

export function groupByCategory(list: ReportEntry[]): { title: string; items: ReportEntry[] }[] {
  const map = new Map<string, ReportEntry[]>();
  for (const e of list) map.set(e.category, [...(map.get(e.category) ?? []), e]);
  const rank = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c);
    return i < 0 ? CATEGORY_ORDER.length : i;
  };
  return [...map.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([title, items]) => ({ title, items }));
}
