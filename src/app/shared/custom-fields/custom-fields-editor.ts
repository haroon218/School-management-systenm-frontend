import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ReactiveFormsModule, type AbstractControl } from '@angular/forms';
import { controlError } from '../../core/http/problem';
import { UiDatePicker } from '../ui/date-picker/date-picker';
import { UiCheckbox, UiFormField, UiInput, UiSelect } from '../ui/form-field/form-field';
import type { CustomField, CustomGroup } from './custom-fields.models';

/** Inputs for a record's custom fields, laid out two per row (long text and checklists take a full row). */
@Component({
  selector: 'app-custom-fields-editor',
  imports: [ReactiveFormsModule, UiCheckbox, UiDatePicker, UiFormField, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible().length) {
      @if (heading()) {
        <h3 class="mb-3 text-sm font-semibold text-fg">{{ heading() }}</h3>
      }
      <div class="grid gap-4 sm:grid-cols-2" [formGroup]="group()">
        @for (f of visible(); track f.key) {
          @let id = 'cf-' + idPrefix() + f.key;
          @switch (f.type) {
            @case ('boolean') {
              <div class="flex flex-col gap-1 sm:col-span-2">
                <label class="flex items-center gap-2 text-sm text-fg">
                  <input type="checkbox" uiCheckbox [id]="id" [formControlName]="f.key" />
                  {{ f.label }}
                  @if (f.required) {
                    <span class="text-danger" aria-hidden="true">*</span>
                  }
                </label>
                @if (f.help) {
                  <p class="pl-6 text-xs text-fg-muted">{{ f.help }}</p>
                }
                @if (err(f); as m) {
                  <p class="pl-6 text-xs text-danger" role="alert">{{ m }}</p>
                }
              </div>
            }
            @case ('multiselect') {
              <fieldset class="flex flex-col gap-1.5 sm:col-span-2">
                <legend class="mb-1 text-sm font-medium text-fg">
                  {{ f.label }}
                  @if (f.required) {
                    <span class="text-danger" aria-hidden="true">*</span>
                  }
                </legend>
                <div class="flex flex-wrap gap-x-5 gap-y-2">
                  @for (o of f.options; track o) {
                    <label class="flex items-center gap-2 text-sm text-fg">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [checked]="has(f, o)"
                        (change)="toggle(f, o)"
                      />
                      {{ o }}
                    </label>
                  }
                </div>
                @if (f.help) {
                  <p class="text-xs text-fg-muted">{{ f.help }}</p>
                }
                @if (err(f); as m) {
                  <p class="text-xs text-danger" role="alert">{{ m }}</p>
                }
              </fieldset>
            }
            @default {
              <ui-form-field
                [label]="f.label"
                [for]="id"
                [required]="f.required"
                [hint]="f.help"
                [error]="err(f)"
                [class.sm:col-span-2]="f.type === 'textarea'"
              >
                @switch (f.type) {
                  @case ('textarea') {
                    <textarea uiInput [id]="id" rows="2" [formControlName]="f.key"></textarea>
                  }
                  @case ('select') {
                    <select uiSelect [id]="id" [formControlName]="f.key">
                      <option value="">{{ f.required ? 'Select…' : 'Not set' }}</option>
                      @for (o of f.options; track o) {
                        <option [value]="o">{{ o }}</option>
                      }
                    </select>
                  }
                  @case ('date') {
                    <ui-date-picker [id]="id" [formControlName]="f.key" />
                  }
                  @default {
                    <input
                      uiInput
                      [id]="id"
                      [type]="inputType(f)"
                      [formControlName]="f.key"
                      [attr.inputmode]="f.type === 'number' ? 'decimal' : null"
                      autocomplete="off"
                    />
                  }
                }
              </ui-form-field>
            }
          }
        }
      </div>
    }
  `,
})
export class CustomFieldsEditor {
  readonly fields = input.required<CustomField[]>();
  readonly group = input.required<CustomGroup>();
  /** Optional section title, shown only when there are fields. */
  readonly heading = input('');
  /** Keeps ids unique when two editors share a page. */
  readonly idPrefix = input('');

  protected readonly visible = computed(() =>
    this.fields().filter((f) => f.is_active && this.group().controls[f.key]),
  );

  protected inputType(f: CustomField): string {
    return f.type === 'number'
      ? 'number'
      : f.type === 'email'
        ? 'email'
        : f.type === 'phone'
          ? 'tel'
          : 'text';
  }

  protected err(f: CustomField): string | null {
    const c = this.group().controls[f.key] as AbstractControl;
    if (c?.touched && c.hasError('phone')) return 'Enter a valid phone number.';
    return controlError(c, f.label);
  }

  protected has(f: CustomField, o: string): boolean {
    const v = this.group().controls[f.key]?.value;
    return Array.isArray(v) && v.includes(o);
  }

  protected toggle(f: CustomField, o: string): void {
    const c = this.group().controls[f.key];
    const cur = Array.isArray(c.value) ? (c.value as string[]) : [];
    // Keep the order the school defined.
    const next = cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o];
    c.setValue(f.options.filter((x) => next.includes(x)));
    c.markAsDirty();
    c.markAsTouched();
  }
}
