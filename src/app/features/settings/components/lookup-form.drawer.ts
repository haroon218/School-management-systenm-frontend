import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type ValidatorFn,
} from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import { problemMessage } from '../../../core/http/problem';

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'switch';
  required?: boolean;
  min?: number;
  max?: number;
  /** Max length for text. */
  maxLength?: number;
  /** Text is upper-cased on save (codes). */
  upper?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
}

export interface LookupFormData {
  title: string;
  description?: string;
  fields: FieldDef[];
  value: Record<string, unknown>;
  /** Problem codes that belong to a field, e.g. { room_code_taken: 'code' }. */
  codeFields?: Record<string, string>;
  save: (value: Record<string, unknown>) => Promise<unknown>;
}

/** Small create/edit form for lookup records (buildings, rooms, departments, designations), driven by `fields`. */
@Component({
  selector: 'app-lookup-form-drawer',
  imports: [
    ReactiveFormsModule,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.title" [description]="data.description">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-4" novalidate>
        @for (f of data.fields; track f.key) {
          @switch (f.type) {
            @case ('switch') {
              <ui-switch [formControlName]="f.key" [description]="f.hint">{{ f.label }}</ui-switch>
            }
            @case ('select') {
              <ui-form-field
                [label]="f.label"
                [for]="'lf-' + f.key"
                [required]="!!f.required"
                [hint]="f.hint"
              >
                <select uiSelect [id]="'lf-' + f.key" [formControlName]="f.key">
                  @for (o of f.options ?? []; track o.value) {
                    <option [value]="o.value">{{ o.label }}</option>
                  }
                </select>
              </ui-form-field>
            }
            @default {
              <ui-form-field
                [label]="f.label"
                [for]="'lf-' + f.key"
                [required]="!!f.required"
                [hint]="f.hint"
                [error]="err(f)"
              >
                <input
                  uiInput
                  [id]="'lf-' + f.key"
                  [type]="f.type"
                  [formControlName]="f.key"
                  [class.uppercase]="f.upper"
                  [attr.min]="f.min"
                  [attr.max]="f.max"
                />
              </ui-form-field>
            }
          }
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LookupFormDrawer {
  protected readonly data = inject<LookupFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly form = new FormGroup(
    Object.fromEntries(
      this.data.fields.map((f) => [
        f.key,
        new FormControl<unknown>(this.data.value[f.key] ?? defaultFor(f), validators(f)),
      ]),
    ),
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected err(f: FieldDef): string | null {
    const c = this.form.controls[f.key];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('min') || c.hasError('max')) return `Enter ${f.min ?? 0}–${f.max ?? '∞'}.`;
    if (c.hasError('maxlength')) return 'Too long.';
    return 'Invalid.';
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const out: Record<string, unknown> = {};
    for (const f of this.data.fields) {
      let v = this.form.controls[f.key].value;
      if (f.type === 'text') v = String(v ?? '').trim();
      if (f.upper && typeof v === 'string') v = v.toUpperCase();
      if (f.type === 'number') v = v === '' || v === null ? null : Number(v);
      out[f.key] = v;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(out);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const field = this.data.codeFields?.[p.code];
      if (field && this.form.controls[field]) {
        this.form.controls[field].setErrors({ server: p.detail });
        return;
      }
      let unmapped = !p.errors?.length;
      for (const fe of p.errors ?? []) {
        const c = this.form.controls[fe.field];
        if (c) c.setErrors({ server: fe.message });
        else unmapped = true;
      }
      if (unmapped) this.error.set(problemMessage(p, { fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}

function defaultFor(f: FieldDef): unknown {
  if (f.type === 'switch') return false;
  if (f.type === 'select') return f.options?.[0]?.value ?? '';
  return '';
}

function validators(f: FieldDef): ValidatorFn[] {
  const v: ValidatorFn[] = [];
  if (f.required && f.type !== 'switch') v.push(Validators.required);
  if (f.min !== undefined) v.push(Validators.min(f.min));
  if (f.max !== undefined) v.push(Validators.max(f.max));
  if (f.maxLength) v.push(Validators.maxLength(f.maxLength));
  return v;
}
