import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { applyProblem, controlError, problemFields, problemMessage } from './problem';

const err = (body: object, status = 422) => new HttpErrorResponse({ status, error: body });
const invalid = err({
  code: 'validation_failed',
  status: 422,
  detail: 'Some fields are invalid.',
  errors: [
    { field: 'name', code: 'required', message: 'Name is required.' },
    { field: 'items.1.qty', code: 'min', message: 'Quantity must be at least 1.' },
    { field: 'branch_id', code: 'invalid', message: 'Pick a campus.' },
  ],
});

describe('problemMessage', () => {
  it('joins every field message instead of the first', () => {
    expect(problemMessage(invalid)).toBe(
      'Name is required. Quantity must be at least 1. Pick a campus.',
    );
  });
  it('prefers a friendly code text, then detail, then fallback', () => {
    const c = err({ code: 'code_taken', status: 409, detail: 'conflict' }, 409);
    expect(problemMessage(c, { codes: { code_taken: 'That code is used.' } })).toBe(
      'That code is used.',
    );
    expect(problemMessage(c)).toBe('conflict');
    expect(problemMessage(err({ code: 'x', status: 500 }, 500), { fallback: 'Nope' })).toBe('Nope');
  });
  it('explains network failures', () => {
    expect(problemMessage(new HttpErrorResponse({ status: 0 }))).toBe('Cannot reach the server.');
  });
});

describe('applyProblem', () => {
  const form = () =>
    new FormGroup({
      name: new FormControl(''),
      items: new FormGroup({ 1: new FormGroup({ qty: new FormControl(0) }) }),
      code: new FormControl(''),
    });

  it('puts each field error on its control and returns the rest', () => {
    const f = form();
    expect(applyProblem(f, invalid)).toBe('Pick a campus.');
    expect(f.get('name')!.getError('server')).toBe('Name is required.');
    expect(f.get('name')!.touched).toBe(true);
    expect(f.get('items.1.qty')!.getError('server')).toBe('Quantity must be at least 1.');
  });
  it('maps server names and codes to controls', () => {
    const f = form();
    expect(applyProblem(f, invalid, { fields: { branch_id: 'code' } })).toBeNull();
    expect(f.get('code')!.getError('server')).toBe('Pick a campus.');
    const g = form();
    const taken = err({ code: 'code_taken', status: 409, detail: 'Code is taken.' }, 409);
    expect(applyProblem(g, taken, { codeFields: { code_taken: 'code' } })).toBeNull();
    expect(g.get('code')!.getError('server')).toBe('Code is taken.');
  });
  it('returns a banner for non-field errors', () => {
    expect(applyProblem(form(), err({ code: 'x', status: 500, detail: 'Boom' }, 500))).toBe('Boom');
  });
});

describe('problemFields', () => {
  it('keys messages by field, first wins, with renames', () => {
    expect(problemFields(invalid, { branch_id: 'campus' })).toEqual({
      name: 'Name is required.',
      'items.1.qty': 'Quantity must be at least 1.',
      campus: 'Pick a campus.',
    });
  });
});

describe('controlError', () => {
  it('stays quiet until touched, then explains', () => {
    const c = new FormControl('', [Validators.required, Validators.maxLength(3)]);
    expect(controlError(c, 'Name')).toBeNull();
    c.markAsTouched();
    expect(controlError(c, 'Name')).toBe('Name is required.');
    c.setValue('abcd');
    expect(controlError(c)).toBe('Use at most 3 characters.');
    c.setErrors({ server: 'Taken.' });
    expect(controlError(c)).toBe('Taken.');
  });
});
