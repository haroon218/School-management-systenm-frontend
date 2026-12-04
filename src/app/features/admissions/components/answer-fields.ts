import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiCheckbox, UiDatePicker, UiFormField, UiInput, UiSelect } from '../../../shared/ui';
import type { FormField } from '../data-access/admissions.models';

export type Answers = Record<string, string | number | boolean>;

/** The school's extra questions (form builder) rendered as inputs. */
@Component({
  selector: 'app-answer-fields',
  imports: [FormsModule, UiCheckbox, UiDatePicker, UiFormField, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-4 sm:grid-cols-2' },
  template: `
    @for (f of fields(); track f.key) {
      @let id = prefix() + f.key;
      @switch (f.type) {
        @case ('checkbox') {
          <label class="flex items-start gap-2 text-sm text-fg sm:col-span-2" [for]="id">
            <input
              type="checkbox"
              uiCheckbox
              [id]="id"
              [name]="id"
              [ngModel]="!!answers()[f.key]"
              (ngModelChange)="set(f.key, $event)"
            />
            <span
              >{{ f.label }}
              @if (f.required) {
                <span class="text-danger" aria-hidden="true"> *</span>
              }
            </span>
          </label>
        }
        @case ('select') {
          <ui-form-field [label]="f.label" [for]="id" [required]="f.required">
            <select
              uiSelect
              [id]="id"
              [name]="id"
              [ngModel]="answers()[f.key] ?? ''"
              (ngModelChange)="set(f.key, $event)"
            >
              <option value="">Select…</option>
              @for (o of f.options ?? []; track o) {
                <option [value]="o">{{ o }}</option>
              }
            </select>
          </ui-form-field>
        }
        @case ('date') {
          <ui-form-field [label]="f.label" [for]="id" [required]="f.required">
            <ui-date-picker
              [id]="id"
              [name]="id"
              [ngModel]="answers()[f.key] ?? null"
              (ngModelChange)="set(f.key, $event ?? '')"
            />
          </ui-form-field>
        }
        @case ('textarea') {
          <ui-form-field [label]="f.label" [for]="id" [required]="f.required" class="sm:col-span-2">
            <textarea
              uiInput
              [id]="id"
              [name]="id"
              rows="3"
              maxlength="4000"
              [ngModel]="answers()[f.key] ?? ''"
              (ngModelChange)="set(f.key, $event)"
            ></textarea>
          </ui-form-field>
        }
        @default {
          <ui-form-field [label]="f.label" [for]="id" [required]="f.required">
            <input
              uiInput
              [id]="id"
              [name]="id"
              [type]="f.type === 'number' ? 'number' : 'text'"
              maxlength="500"
              [ngModel]="answers()[f.key] ?? ''"
              (ngModelChange)="
                set(
                  f.key,
                  f.type === 'number' && $event !== '' && $event !== null ? +$event : ($event ?? '')
                )
              "
            />
          </ui-form-field>
        }
      }
    }
  `,
})
export class AnswerFields {
  readonly fields = input.required<FormField[]>();
  readonly answers = input.required<Answers>();
  readonly prefix = input('ans-');
  readonly answersChange = output<Answers>();

  protected set(key: string, v: string | number | boolean): void {
    this.answersChange.emit({ ...this.answers(), [key]: v });
  }
}

/** Drops empty answers before sending. */
export function compactAnswers(a: Answers): Answers {
  return Object.fromEntries(
    Object.entries(a).filter(([, v]) => v !== '' && v !== false && v != null),
  );
}
