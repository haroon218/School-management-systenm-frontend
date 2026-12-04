import type { AbstractControl, FormGroup } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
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
 * fields, anything else is returned as a banner message.
 */
export function applyError(
  form: FormGroup,
  e: unknown,
  codeFields: Record<string, string>,
  fallback: string,
): string | null {
  const p = toProblem(e);
  const field = codeFields[p.code];
  if (field && form.get(field)) {
    form.get(field)!.setErrors({ server: p.detail });
    return null;
  }
  if (p.errors?.length) {
    let banner: string | null = null;
    for (const fe of p.errors) {
      const c = form.get(fe.field.split('.')[0]);
      if (c) c.setErrors({ server: fe.message });
      else banner = fe.message;
    }
    return banner;
  }
  return ACADEMICS_ERRORS[p.code] ?? p.detail ?? fallback;
}
