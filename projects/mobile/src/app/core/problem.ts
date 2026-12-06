import { HttpErrorResponse } from '@angular/common/http';
import type { Problem } from './models';

/** Turns any failed call into a Problem a person can read. */
export function toProblem(e: unknown): Problem {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0)
      return {
        status: 0,
        code: 'offline',
        detail: 'Can’t reach the school. Check your connection.',
      };
    const body = (e.error ?? {}) as Partial<Problem> & { title?: string };
    return {
      status: e.status,
      code: body.code ?? 'error',
      detail: body.errors?.[0]?.message ?? body.detail ?? body.title ?? 'Something went wrong.',
      errors: body.errors,
    };
  }
  return { status: 0, code: 'error', detail: 'Something went wrong.' };
}

export const problemText = (e: unknown) => toProblem(e).detail;
