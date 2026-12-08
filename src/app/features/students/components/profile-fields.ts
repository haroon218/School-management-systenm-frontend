import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { UiDatePicker, UiFormField, UiInput, UiSelect, todayIso } from '../../../shared/ui';
import { CustomFieldsEditor, type CustomFieldsState } from '../../../shared/custom-fields';
import {
  BLOOD_GROUPS,
  GENDERS,
  type Gender,
  type Student,
  type StudentProfileInput,
} from '../data-access/students.models';

const pastDate = (c: AbstractControl): ValidationErrors | null =>
  c.value && c.value >= todayIso() ? { past: true } : null;

/** The student profile form used by the admission wizard and the edit drawer. */
export function profileForm(fb: NonNullableFormBuilder, s?: Student | null) {
  return fb.group({
    first_name: [s?.first_name ?? '', [Validators.required, Validators.maxLength(80)]],
    last_name: [s?.last_name ?? '', Validators.maxLength(80)],
    dob: [s?.dob ?? '', [Validators.required, pastDate]],
    gender: [(s?.gender ?? '') as Gender | '', Validators.required],
    admission_no: ['', [Validators.maxLength(30)]],
    admission_date: [s?.admission_date ?? todayIso()],
    blood_group: [s?.blood_group ?? ''],
    category: [s?.category ?? '', Validators.maxLength(40)],
    national_id: [s?.national_id ?? '', Validators.maxLength(40)],
    religion: [s?.religion ?? '', Validators.maxLength(40)],
    line1: [s?.address?.line1 ?? ''],
    city: [s?.address?.city ?? ''],
    previous_school: [s?.previous_school ?? '', Validators.maxLength(160)],
    medical_notes: [s?.medical_notes ?? '', Validators.maxLength(2000)],
  });
}

export type ProfileForm = ReturnType<typeof profileForm>;

/** Form value → API profile fields (blank optionals become null). */
export function profileValue(f: ProfileForm): StudentProfileInput & { admission_no: string } {
  const v = f.getRawValue();
  const n = (x: string) => x.trim() || null;
  return {
    first_name: v.first_name.trim(),
    last_name: v.last_name.trim(),
    dob: v.dob,
    gender: v.gender as Gender,
    admission_no: v.admission_no.trim(),
    admission_date: v.admission_date || null,
    blood_group: v.blood_group || null,
    category: n(v.category),
    national_id: n(v.national_id),
    religion: n(v.religion),
    address: Object.fromEntries(
      Object.entries({ line1: v.line1.trim(), city: v.city.trim() }).filter(([, x]) => x),
    ),
    previous_school: n(v.previous_school),
    medical_notes: n(v.medical_notes),
  };
}

export function profileError(c: AbstractControl): string | null {
  if (!c.touched || c.valid) return null;
  if (c.hasError('server')) return c.getError('server') as string;
  if (c.hasError('required')) return 'Required.';
  if (c.hasError('past')) return 'Must be in the past.';
  return 'Too long.';
}

/** Profile inputs; `admission` shows admission number/date (new students only). */
@Component({
  selector: 'app-profile-fields',
  imports: [CustomFieldsEditor, ReactiveFormsModule, UiDatePicker, UiFormField, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <ng-container [formGroup]="form()">
      <div class="grid gap-4 sm:grid-cols-2">
        <ui-form-field label="First name" for="pf-first" required [error]="e('first_name')">
          <input uiInput id="pf-first" formControlName="first_name" autocomplete="off" />
        </ui-form-field>
        <ui-form-field label="Last name" for="pf-last" [error]="e('last_name')">
          <input uiInput id="pf-last" formControlName="last_name" autocomplete="off" />
        </ui-form-field>
      </div>
      <div class="grid gap-4 sm:grid-cols-3">
        <ui-form-field label="Date of birth" for="pf-dob" required [error]="e('dob')">
          <ui-date-picker id="pf-dob" formControlName="dob" [max]="today" />
        </ui-form-field>
        <ui-form-field label="Gender" for="pf-gender" required [error]="e('gender')">
          <select uiSelect id="pf-gender" formControlName="gender">
            <option value="" disabled>Select…</option>
            @for (g of genders; track g.value) {
              <option [value]="g.value">{{ g.label }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Blood group" for="pf-blood">
          <select uiSelect id="pf-blood" formControlName="blood_group">
            <option value="">Unknown</option>
            @for (b of bloodGroups; track b) {
              <option [value]="b">{{ b }}</option>
            }
          </select>
        </ui-form-field>
      </div>
      @if (admission()) {
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field
            label="Admission number"
            for="pf-adm"
            [error]="e('admission_no')"
            hint="Leave blank to use the next number automatically."
          >
            <input uiInput id="pf-adm" formControlName="admission_no" class="uppercase" />
          </ui-form-field>
          <ui-form-field label="Admission date" for="pf-admdate">
            <ui-date-picker id="pf-admdate" formControlName="admission_date" />
          </ui-form-field>
        </div>
      }
      <div class="grid gap-4 sm:grid-cols-3">
        <ui-form-field label="Category" for="pf-cat" hint="e.g. Staff child, Scholarship">
          <input uiInput id="pf-cat" formControlName="category" />
        </ui-form-field>
        <ui-form-field label="B-Form / national ID" for="pf-nid">
          <input uiInput id="pf-nid" formControlName="national_id" />
        </ui-form-field>
        <ui-form-field label="Religion" for="pf-rel">
          <input uiInput id="pf-rel" formControlName="religion" />
        </ui-form-field>
      </div>
      <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <ui-form-field label="Address" for="pf-line1">
          <input uiInput id="pf-line1" formControlName="line1" />
        </ui-form-field>
        <ui-form-field label="City" for="pf-city">
          <input uiInput id="pf-city" formControlName="city" />
        </ui-form-field>
      </div>
      <ui-form-field label="Previous school" for="pf-prev">
        <input uiInput id="pf-prev" formControlName="previous_school" />
      </ui-form-field>
      <ui-form-field
        label="Medical notes"
        for="pf-med"
        hint="Allergies, conditions, medication. Visible to staff."
      >
        <textarea uiInput id="pf-med" rows="2" formControlName="medical_notes"></textarea>
      </ui-form-field>
    </ng-container>
    @if (custom(); as c) {
      <app-custom-fields-editor
        class="mt-2 block border-t border-border pt-4"
        [class.hidden]="!c.fields().length"
        heading="More details"
        [fields]="c.fields()"
        [group]="c.group()"
      />
    }
  `,
})
export class ProfileFields {
  readonly form = input.required<ProfileForm>();
  readonly admission = input(false);
  /** The school's custom student fields, shown under the standard ones. */
  readonly custom = input<CustomFieldsState | null>(null);
  protected readonly genders = GENDERS;
  protected readonly bloodGroups = BLOOD_GROUPS;
  protected readonly today = todayIso();

  protected e(name: keyof ProfileForm['controls']): string | null {
    return profileError((this.form() as FormGroup).get(name)!);
  }
}

/** Maps backend field errors / codes onto the profile form; returns a banner message for the rest. */
export function applyProfileError(
  f: ProfileForm,
  problem: { code: string; detail?: string; errors?: { field: string; message: string }[] },
): string | null {
  if (problem.code === 'admission_no_taken') {
    f.controls.admission_no.setErrors({ server: problem.detail });
    f.controls.admission_no.markAsTouched();
    return problem.detail ?? null;
  }
  let banner: string | null = null;
  for (const fe of problem.errors ?? []) {
    const c = f.get(fe.field);
    if (c) {
      c.setErrors({ server: fe.message });
      c.markAsTouched();
    } else banner = fe.message;
  }
  return problem.errors?.length ? banner : null;
}
