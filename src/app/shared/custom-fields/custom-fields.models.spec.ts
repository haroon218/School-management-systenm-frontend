import { describe, expect, it } from 'vitest';
import {
  applyCustomErrors,
  customGroup,
  customText,
  customValue,
  keyFromLabel,
  parseOptions,
  type CustomField,
} from './custom-fields.models';

const f = (
  key: string,
  type: CustomField['type'],
  extra: Partial<CustomField> = {},
): CustomField => ({
  id: key,
  entity: 'student',
  key,
  label: key,
  type,
  options: [],
  required: false,
  help: '',
  in_list: false,
  sort_order: 0,
  is_active: true,
  ...extra,
});

describe('custom fields', () => {
  it('derives keys from labels', () => {
    expect(keyFromLabel('Blood donor?')).toBe('blood_donor');
    expect(keyFromLabel('  2nd Language ')).toBe('nd_language');
    expect(keyFromLabel('!')).toBe('');
  });

  it('parses options one per line without duplicates', () => {
    expect(parseOptions('Red\n red \n\nBlue ')).toEqual(['Red', 'Blue']);
  });

  it('renders values as text', () => {
    expect(customText(f('a', 'boolean'), false)).toBe('No');
    expect(customText(f('a', 'multiselect'), ['x', 'y'])).toBe('x, y');
    expect(customText(f('a', 'text'), null)).toBe('');
  });

  it('builds controls with validation and skips inactive fields', () => {
    const defs = [
      f('house', 'select', { required: true, options: ['Red'] }),
      f('mail', 'email'),
      f('sports', 'multiselect', { required: true, options: ['A'] }),
      f('old', 'text', { is_active: false }),
    ];
    const g = customGroup(defs, { mail: 'bad' });
    expect(Object.keys(g.controls)).toEqual(['house', 'mail', 'sports']);
    expect(g.controls['house'].hasError('required')).toBe(true);
    expect(g.controls['mail'].hasError('email')).toBe(true);
    expect(g.controls['sports'].hasError('required')).toBe(true);
  });

  it('sends all values on create and only changed ones on update', () => {
    const defs = [f('h', 'number'), f('n', 'text'), f('b', 'boolean')];
    const g = customGroup(defs, { n: 'x' });
    g.controls['h'].setValue('42');
    expect(customValue(g, defs)).toEqual({ h: 42, n: 'x', b: false });
    expect(customValue(g, defs, true)).toBeUndefined();
    g.controls['n'].setValue('  ');
    g.controls['n'].markAsDirty();
    expect(customValue(g, defs, true)).toEqual({ n: null });
  });

  it('moves custom field errors onto their controls', () => {
    const defs = [f('house', 'select')];
    const g = customGroup(defs, {});
    const rest = applyCustomErrors(g, {
      type: '',
      title: '',
      status: 422,
      code: 'validation_failed',
      detail: 'invalid',
      errors: [
        { field: 'custom_fields.house', code: 'x', message: 'Pick one.' },
        { field: 'first_name', code: 'x', message: 'Required.' },
      ],
    });
    expect(g.controls['house'].getError('server')).toBe('Pick one.');
    expect(rest.errors?.map((e) => e.field)).toEqual(['first_name']);
  });
});
