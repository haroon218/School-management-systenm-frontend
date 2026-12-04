import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import {
  ASSESSMENT_MODES,
  SUBJECT_COLORS,
  SUBJECT_TYPES,
  subjectTone,
  type AssessmentMode,
  type Subject,
  type SubjectInput,
  type SubjectType,
} from '../data-access/academics.models';
import { applyError, fieldError } from './form-error';

export interface SubjectDrawerData {
  subject: Subject | null;
  save: (id: string | null, input: Partial<SubjectInput>) => Promise<unknown>;
}

/** Add / edit a subject. */
@Component({
  selector: 'app-subject-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.subject ? 'Edit subject' : 'Add subject'"
      description="Subjects are shared by all branches; add them to classes in the curriculum."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-4" novalidate>
        <div class="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <ui-form-field label="Name" for="sb-name" required [error]="err('name')">
            <input uiInput id="sb-name" formControlName="name" placeholder="Mathematics" />
          </ui-form-field>
          <ui-form-field label="Code" for="sb-code" required [error]="err('code')">
            <input
              uiInput
              id="sb-code"
              formControlName="code"
              class="uppercase"
              placeholder="MATH"
            />
          </ui-form-field>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Type" for="sb-type">
            <select uiSelect id="sb-type" formControlName="type">
              @for (t of types; track t.value) {
                <option [value]="t.value">{{ t.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Assessed by" for="sb-mode">
            <select uiSelect id="sb-mode" formControlName="mode">
              @for (m of modes; track m.value) {
                <option [value]="m.value">{{ m.label }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <fieldset>
          <legend class="mb-1.5 text-sm font-medium text-fg">Colour</legend>
          <div class="flex flex-wrap gap-2">
            @for (c of colors; track c) {
              <button
                type="button"
                class="flex h-8 items-center rounded-md px-3 text-xs font-medium ring-offset-2 ring-offset-surface transition"
                [class]="tone(c)"
                [class.ring-2]="form.controls.color.value === c"
                [class.ring-ring]="form.controls.color.value === c"
                [attr.aria-pressed]="form.controls.color.value === c"
                (click)="form.controls.color.setValue(c)"
              >
                {{ form.controls.code.value.toUpperCase() || 'ABC' }}
              </button>
            }
          </div>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.subject ? 'Save' : 'Add subject' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SubjectDrawer {
  protected readonly data = inject<SubjectDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly s = this.data.subject;
  protected readonly types = SUBJECT_TYPES;
  protected readonly modes = ASSESSMENT_MODES;
  protected readonly colors = Object.keys(SUBJECT_COLORS);
  protected readonly tone = subjectTone;

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [
      this.s?.name ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    ],
    code: [
      this.s?.code ?? '',
      [Validators.required, Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9-]+$/)],
    ],
    type: [(this.s?.type ?? 'core') as SubjectType],
    mode: [(this.s?.assessment_mode ?? 'marks') as AssessmentMode],
    color: [this.s?.color ?? 'primary'],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected err(name: 'name' | 'code'): string | null {
    return fieldError(this.form.controls[name]);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.s?.id ?? null, {
        name: v.name.trim(),
        code: v.code.trim().toUpperCase(),
        type: v.type,
        assessment_mode: v.mode,
        color: v.color,
      });
      this.ref.close(true);
    } catch (e) {
      this.error.set(
        applyError(this.form, e, { subject_code_taken: 'code' }, 'Could not save the subject.'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
