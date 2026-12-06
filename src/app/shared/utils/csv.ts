/** A CSV cell value before quoting. */
export type CsvCell = string | number | null | undefined;

/** Same rule as the API (D079): text a spreadsheet would run as a formula gets a leading apostrophe. */
export function safeCell(s: string): string {
  if (s.length < 2 && s !== '=' && s !== '@') return s;
  if (/^[=+\-@\t\r]/.test(s)) {
    const numeric = /^[+-]?\d+(\.\d+)?$/.test(s);
    return numeric && s[0] !== '=' && s[0] !== '@' ? s : `'${s}`;
  }
  return s;
}

function quote(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Rows (the first is the header) as CSV text: a UTF-8 BOM, CRLF lines, formula-safe cells. */
export function toCsv(rows: CsvCell[][]): string {
  const lines = rows.map((r) =>
    r.map((c) => quote(safeCell(c == null ? '' : String(c)))).join(','),
  );
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** "<base>-YYYY-MM-DD.csv" for today. */
export function csvName(base: string, today = new Date()): string {
  return `${base}-${today.toISOString().slice(0, 10)}.csv`;
}

/** Minor units as a plain decimal, like the API's exports: 125050 → "1250.50". */
export function csvMoney(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
