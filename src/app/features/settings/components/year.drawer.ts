import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  type ValidationErrors,
} from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
} from '../../../shared/ui';
import type { AcademicYear, YearInput } from '../data-access/settings.models';
import { problemMessage } from '../../../core/http/problem';

export interface YearDrawerData {
  year: AcademicYear | null;
  /** Prefill for a new year (the one after the latest). */
  suggestion?: Pick<YearInput, 'name' | 'start_date' | 'end_date'>;
  save: (id: string | null, input: Omit<YearInput, 'branch_id'>) => Promise<unknown>;
}

const datesInOrder = (g: AbstractControl): ValidationErrors | null => {
  const { start_date, end_date } = g.value as { start_date: string; end_date: string };
  return start_date && end_date && end_date <= start_date ? { order: true } : null;
};

/** Create an academic year or change its name/dates. */
@Component({
  selector: 'app-year-drawer',
  imports: [
    ReactiveFormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.year ? 'Edit ' + data.year.name : 'New academic year'"
      description="New years start as planned. Activate one when the session begins."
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
        <ui-form-field
          label="Name"
          for="yr-name"
          required
          hint="e.g. 2027–28"
          [error]="nameError()"
        >
          <input uiInput id="yr-name" formControlName="name" />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Starts" for="yr-start" required>
            <ui-date-picker id="yr-start" formControlName="start_date" />
          </ui-form-field>
          <ui-form-field
            label="Ends"
            for="yr-end"
            required
            [error]="
              form.touched && form.hasError('order') ? 'Must be after the start date.' : null
            "
          >
            <ui-date-picker id="yr-end" formControlName="end_date" />
          </ui-form-field>
        </div>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.year ? 'Save' : 'Create year' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class YearDrawer {
  protected readonly data = inject<YearDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly seed = this.data.year ?? this.data.suggestion;

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      name: [
        this.seed?.name ?? '',
        [Validators.required, Validators.minLength(2), Validators.maxLength(40)],
      ],
      start_date: [this.seed?.start_date ?? '', Validators.required],
      end_date: [this.seed?.end_date ?? '', Validators.required],
    },
    { validators: datesInOrder },
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected nameError(): string | null {
    const c = this.form.controls.name;
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    return c.hasError('required') ? 'Required.' : 'Use 2–40 characters.';
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      if (!this.form.value.start_date || !this.form.value.end_date)
        this.error.set('Pick both dates.');
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.data.year?.id ?? null, { ...v, name: v.name.trim() });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'year_name_taken') this.form.controls.name.setErrors({ server: p.detail });
      else this.error.set(problemMessage(p, { fallback: 'Could not save the year.' }));
    } finally {
      this.saving.set(false);
    }
  }
}

/** The year after `latest`: same dates +1 year, name "2027–28" style when the old name follows it. */
export function nextYearSuggestion(
  latest: Pick<AcademicYear, 'name' | 'start_date' | 'end_date'> | undefined,
  today: string,
): Pick<YearInput, 'name' | 'start_date' | 'end_date'> {
  const bump = (d: string) => String(+d.slice(0, 4) + 1) + d.slice(4);
  if (!latest) {
    const y = +today.slice(0, 4);
    return {
      name: `${y}–${String(y + 1).slice(2)}`,
      start_date: `${y}-04-01`,
      end_date: `${y + 1}-03-31`,
    };
  }
  const start = bump(latest.start_date);
  const end = bump(latest.end_date);
  const sy = +start.slice(0, 4);
  const ey = +end.slice(0, 4);
  const name = sy === ey ? String(sy) : `${sy}–${String(ey).slice(2)}`;
  return { name, start_date: start, end_date: end === `${ey}-02-29` ? `${ey}-02-28` : end };
}
