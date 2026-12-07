/**
 * Turns a phone number as people type it into international (E.164) form, e.g. `0300 123 4567` or
 * `0092-300-1234567` → `+923001234567`. Local numbers (leading 0) get `countryCode`. Anything it can't
 * read is returned trimmed, so the form's validation still explains the problem.
 */
export function toE164(raw: string, countryCode = '92'): string {
  const v = raw.trim();
  if (!v) return v;
  const digits = v.replace(/[\s\-().]/g, '');
  if (/^\+[1-9]\d{6,14}$/.test(digits)) return digits;
  if (/^00[1-9]\d{6,14}$/.test(digits)) return '+' + digits.slice(2);
  if (/^0[1-9]\d{6,12}$/.test(digits)) return '+' + countryCode + digits.slice(1);
  if (digits.startsWith(countryCode) && /^\d{9,15}$/.test(digits)) return '+' + digits;
  return v;
}

/**
 * Search text for a phone number, so a search typed as `0300 123 4567` also finds `+923001234567`: a query that is
 * only a phone number becomes its digits without leading zeros (a substring of both forms). Other text is unchanged.
 */
export function phoneQuery(q: string): string {
  const v = q.trim();
  if (!/^\+?[\d\s\-().]+$/.test(v)) return v;
  const digits = v.replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 4 ? digits : v;
}
