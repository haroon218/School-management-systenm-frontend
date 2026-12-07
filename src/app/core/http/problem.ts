import { HttpErrorResponse } from '@angular/common/http';
import type { AbstractControl, FormGroup } from '@angular/forms';
import { toProblem, type ApiProblem } from './api.models';

/**
 * One place for turning an API error into what a form shows. The backend returns 422 with every failing field at
 * once (`errors[]`); forms put each message under its control and only show a banner for what has no control.
 */

export interface ProblemOptions {
  /** Friendly text per error `code` (e.g. a feature's `FEES_ERRORS`). Wins over the server's `detail`. */
  codes?: Record<string, string>;
  /** Server field name → form control path, when they differ (e.g. `amount_minor` → `amount`). */
  fields?: Record<string, string>;
  /** Error codes that belong to one control, e.g. `{ code_taken: 'code' }`. */
  codeFields?: Record<string, string>;
  /** Shown when nothing better is known. */
  fallback?: string;
}

/**
 * Every message in the problem as one sentence list, for banners and toasts. Unlike `errors[0]`, nothing the
 * server reported is dropped.
 */
export function problemMessage(e: unknown, opts: ProblemOptions = {}): string {
  const p = asProblem(e);
  if (opts.codes?.[p.code]) return opts.codes[p.code];
  if (p.errors?.length) return unique(p.errors.map((f) => f.message)).join(' ');
  return p.detail || opts.fallback || 'Something went wrong. Please try again.';
}

/**
 * Puts a failed save on a reactive form: each field error lands on its control as `{ server: message }` (and the
 * control is marked touched so it shows), a code tied to a field goes there, and the rest comes back as the banner
 * text (null when everything found a home).
 */
export function applyProblem(
  form: FormGroup,
  e: unknown,
  opts: ProblemOptions = {},
): string | null {
  const p = asProblem(e);
  const coded = opts.codeFields?.[p.code];
  if (coded && put(form, coded, opts.codes?.[p.code] ?? p.detail ?? opts.fallback ?? ''))
    return null;
  if (p.errors?.length) {
    const left: string[] = [];
    for (const fe of p.errors) {
      if (!put(form, controlFor(form, fe.field, opts.fields), fe.message)) left.push(fe.message);
    }
    return left.length ? unique(left).join(' ') : null;
  }
  return (
    opts.codes?.[p.code] ?? p.detail ?? opts.fallback ?? 'Something went wrong. Please try again.'
  );
}

/** Field errors keyed by the server field name (after `fields` mapping), for signal-based forms. */
export function problemFields(
  e: unknown,
  fields: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const fe of asProblem(e).errors ?? []) {
    const k = fields[fe.field] ?? fe.field;
    out[k] ??= fe.message;
  }
  return out;
}

/** Standard text for a control's first error; null until the user has touched it. */
export function controlError(c: AbstractControl | null, label = 'This'): string | null {
  if (!c || !c.touched || c.valid) return null;
  const e = c.errors ?? {};
  if (e['server']) return e['server'] as string;
  if (e['required']) return `${label} is required.`;
  if (e['email']) return 'Enter a valid email address.';
  if (e['minlength'])
    return `Use at least ${(e['minlength'] as { requiredLength: number }).requiredLength} characters.`;
  if (e['maxlength'])
    return `Use at most ${(e['maxlength'] as { requiredLength: number }).requiredLength} characters.`;
  if (e['min']) return `Must be at least ${(e['min'] as { min: number }).min}.`;
  if (e['max']) return `Must be at most ${(e['max'] as { max: number }).max}.`;
  if (e['pattern']) return `${label} has an invalid format.`;
  const first = Object.values(e)[0];
  return typeof first === 'string' ? first : `${label} is invalid.`;
}

/** `items.2.qty` → the control at that path, trying shorter prefixes so a nested error still lands near its field. */
function controlFor(form: FormGroup, field: string, map?: Record<string, string>): string {
  if (map?.[field]) return map[field];
  const parts = field.split('.');
  for (let n = parts.length; n > 0; n--) {
    const path = parts.slice(0, n).join('.');
    if (form.get(path)) return path;
  }
  return field;
}

function put(form: FormGroup, path: string, message: string): boolean {
  const c = form.get(path);
  if (!c) return false;
  c.setErrors({ ...(c.errors ?? {}), server: message });
  c.markAsTouched();
  return true;
}

/** Accepts a raw HTTP error or a problem already extracted with `toProblem`. */
function asProblem(e: unknown): ApiProblem {
  if (
    e &&
    typeof e === 'object' &&
    !(e instanceof HttpErrorResponse) &&
    !(e instanceof Error) &&
    'code' in e
  )
    return e as ApiProblem;
  return toProblem(e);
}

function unique(xs: string[]): string[] {
  return [...new Set(xs)];
}
