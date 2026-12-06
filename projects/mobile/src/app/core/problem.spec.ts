import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { toProblem } from './problem';

describe('toProblem', () => {
  it('reads the API problem, preferring the first field error', () => {
    const e = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'validation',
        detail: 'Invalid.',
        errors: [{ field: 'x', code: 'y', message: 'Fix x.' }],
      },
    });
    expect(toProblem(e)).toMatchObject({ status: 422, code: 'validation', detail: 'Fix x.' });
  });

  it('explains being offline', () => {
    expect(toProblem(new HttpErrorResponse({ status: 0 })).code).toBe('offline');
  });
});
