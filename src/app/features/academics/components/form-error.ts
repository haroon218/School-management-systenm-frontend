import type { AbstractControl, FormGroup } from '@angular/forms';
import { applyProblem } from '../../../core/http/problem';
import { ACADEMICS_ERRORS } from '../data-access/academics.models';

/** Standard field error text for the academics drawers. */
export function fieldError(c: AbstractControl): string | null {
  if (!c.touched || c.valid) return null;
  if (c.hasError('server')) return c.getError('server') as string;
  if (c.hasError('required')) return 'Required.';
  if (c.hasError('pattern')) return 'Letters, digits and dashes only.';
  if (c.hasError('min') || c.hasError('max')) return 'Out of range.';
  if (c.hasError('minlength')) return 'Too short.';
  return 'Too long.';
}

/**
 * Puts a save error on the form: conflict codes listed in `codeFields` go to that field, validation errors to their
 * fields, anything else is returned as a banner message. Thin wrapper over the shared `applyProblem`.
 */
export function applyError(
  form: FormGroup,
  e: unknown,
  codeFields: Record<string, string>,
  fallback: string,
): string | null {
  return applyProblem(form, e, { codeFields, codes: ACADEMICS_ERRORS, fallback });
}
