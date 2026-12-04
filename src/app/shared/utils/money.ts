/**
 * Money input helpers. Amounts are integer minor units (`*_minor`, 2 decimals) end to end; these only
 * convert what a person types into minor units and back. Never do float maths on money.
 */

/** "1,250.5" → 125050; null when it isn't a non-negative amount with up to 2 decimals. */
export function toMinor(text: string): number | null {
  const s = text.replace(/,/g, '').trim();
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** 125050 → "1250.50"; whole amounts drop the decimals ("1250"). */
export function fromMinor(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const frac = Math.abs(minor % 100);
  return frac ? `${whole}.${String(frac).padStart(2, '0')}` : String(whole);
}
