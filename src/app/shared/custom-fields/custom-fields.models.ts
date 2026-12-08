import {
  FormControl,
  FormGroup,
  Validators,
  type AbstractControl,
  type ValidationErrors,
  type ValidatorFn,
} from '@angular/forms';
import type { ApiProblem } from '../../core/http/api.models';

/**
 * Custom fields (D093): extra fields a school adds to student, guardian and staff records without code changes.
 * Definitions come from /custom-fields; values live in each record's `custom_fields` object keyed by field key.
 */

export type CustomEntity = 'student' | 'guardian' | 'employee';
export type CustomFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'phone'
  | 'email';

export interface CustomField {
  id: string;
  entity: CustomEntity;
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  help: string;
  in_list: boolean;
  sort_order: number;
  is_active: boolean;
}

export type CustomFieldInput = Partial<
  Pick<
    CustomField,
    'entity' | 'key' | 'label' | 'type' | 'options' | 'required' | 'help' | 'in_list' | 'is_active'
  >
>;

export type CustomValues = Record<string, unknown>;

export const CUSTOM_ENTITIES: { value: CustomEntity; label: string; record: string }[] = [
  { value: 'student', label: 'Students', record: 'student' },
  { value: 'guardian', label: 'Guardians', record: 'guardian' },
  { value: 'employee', label: 'Staff', record: 'staff member' },
];

export const CUSTOM_FIELD_TYPES: { value: CustomFieldType; label: string; hint: string }[] = [
  { value: 'text', label: 'Short text', hint: 'A name, number or code.' },
  { value: 'textarea', label: 'Paragraph', hint: 'Longer notes.' },
  { value: 'number', label: 'Number', hint: 'Height, weight, sibling count…' },
  { value: 'date', label: 'Date', hint: 'Any calendar date.' },
  { value: 'select', label: 'Dropdown', hint: 'Pick one option.' },
  { value: 'multiselect', label: 'Checklist', hint: 'Tick any number of options.' },
  { value: 'boolean', label: 'Yes / No', hint: 'A single tick box.' },
  { value: 'phone', label: 'Phone', hint: 'A phone number.' },
  { value: 'email', label: 'Email', hint: 'An email address.' },
];

export const CUSTOM_FIELD_ERRORS: Record<string, string> = {
  field_in_use:
    'Some records already have a value for this field. Turn it off instead, so their data is kept.',
  too_many_fields: 'A record type can have up to 50 custom fields.',
};

export const typeLabel = (t: CustomFieldType) =>
  CUSTOM_FIELD_TYPES.find((x) => x.value === t)?.label ?? t;

/** A field key from its label: "Blood donor?" → "blood_donor". */
export function keyFromLabel(label: string): string {
  const k = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/, '');
  return k.length >= 2 ? k : '';
}

/** Options as typed one per line → a clean, de-duplicated list. */
export function parseOptions(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const o = line.trim();
    if (o && !seen.has(o.toLowerCase())) {
      seen.add(o.toLowerCase());
      out.push(o);
    }
  }
  return out;
}

/** A value as text for lists and profiles ("" when unset). */
export function customText(f: Pick<CustomField, 'type'>, v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (f.type === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

const PHONE = /^\+?[0-9 ()-]{7,20}$/;
const phone: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  c.value && !PHONE.test(String(c.value).trim()) ? { phone: true } : null;
const requiredList: ValidatorFn = (c) =>
  Array.isArray(c.value) && c.value.length ? null : { required: true };

/** One control per active field, seeded from the record's values. */
export function customGroup(fields: CustomField[], values: CustomValues | null | undefined) {
  const group = new FormGroup<Record<string, FormControl<unknown>>>({});
  for (const f of fields) {
    if (!f.is_active) continue;
    const v = values?.[f.key];
    const vs: ValidatorFn[] = [];
    let initial: unknown = v ?? '';
    switch (f.type) {
      case 'multiselect':
        initial = Array.isArray(v) ? v : [];
        if (f.required) vs.push(requiredList);
        break;
      case 'boolean':
        // A tick box always has an answer, so "required" is met by unticked (No) too.
        initial = typeof v === 'boolean' ? v : false;
        break;
      default:
        if (f.required) vs.push(Validators.required);
        if (f.type === 'email') vs.push(Validators.email);
        if (f.type === 'phone') vs.push(phone);
        if (f.type === 'text') vs.push(Validators.maxLength(500));
        if (f.type === 'textarea') vs.push(Validators.maxLength(2000));
    }
    group.addControl(f.key, new FormControl<unknown>(initial, vs));
  }
  return group;
}

export type CustomGroup = ReturnType<typeof customGroup>;

/**
 * The values to send: every control (create) or only the changed ones (update), with blanks as null so the server
 * clears them. Returns undefined when there is nothing to send.
 */
export function customValue(
  group: CustomGroup,
  fields: CustomField[],
  onlyChanged = false,
): CustomValues | undefined {
  const out: CustomValues = {};
  for (const f of fields) {
    const c = group.controls[f.key];
    if (!c || (onlyChanged && !c.dirty)) continue;
    let v = c.value;
    if (typeof v === 'string') v = v.trim();
    if (f.type === 'number' && v !== '' && v !== null) v = Number(v);
    if (v === '' || (Array.isArray(v) && !v.length)) v = null;
    out[f.key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Puts `custom_fields.<key>` errors from a failed save on the custom-field controls and returns the problem
 * without them, so the form's own handling only sees its fields.
 */
export function applyCustomErrors(group: CustomGroup, p: ApiProblem): ApiProblem {
  if (!p.errors?.length) return p;
  const rest = p.errors.filter((fe) => {
    const key = fe.field.startsWith('custom_fields.') ? fe.field.slice(14) : null;
    const c = key ? group.controls[key] : null;
    if (!c) return true;
    c.setErrors({ ...(c.errors ?? {}), server: fe.message });
    c.markAsTouched();
    return false;
  });
  if (rest.length === p.errors.length) return p;
  // Everything was a custom field: no banner needed beyond the inline messages.
  return { ...p, errors: rest, detail: rest.length ? p.detail : '' };
}
