import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import {
  STUDENT_ERRORS,
  type ClassOption,
  type Enrollment,
  type SectionOption,
} from '../data-access/students.models';
import { problemMessage } from '../../../core/http/problem';

export interface PlacementData {
  studentName: string;
  yearName: string;
  /** The current-year enrollment; null → enroll the student in this year. */
  enrollment: Enrollment | null;
  classes: ClassOption[];
  sections: SectionOption[];
  save: (classId: string, sectionId: string, rollNo: string) => Promise<unknown>;
}

/** Change section/roll number, or enroll an unenrolled student in the current year. */
@Component({
  selector: 'app-placement-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.enrollment ? 'Change section' : 'Enroll in ' + data.yearName"
      [description]="
        data.studentName +
        (data.enrollment ? ' · ' + data.enrollment.class_name + ', ' + data.yearName : '')
      "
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
        @if (!data.enrollment) {
          <ui-form-field
            label="Class"
            for="pl-class"
            required
            [error]="
              form.controls.class_id.touched && form.controls.class_id.invalid ? 'Required.' : null
            "
          >
            <select uiSelect id="pl-class" formControlName="class_id">
              <option value="" disabled>Choose a class…</option>
              @for (c of data.classes; track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-form-field label="Section" for="pl-section">
          <select uiSelect id="pl-section" formControlName="section_id">
            <option value="">No section yet</option>
            @for (s of sections(); track s.id) {
              <option [value]="s.id">
                Section {{ s.name }}{{ s.capacity ? ' · ' + s.capacity + ' seats' : '' }}
              </option>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="Roll number"
          for="pl-roll"
          [error]="rollError()"
          hint="Needs a section. Unique in the section."
        >
          <input uiInput id="pl-roll" formControlName="roll_no" class="w-32" />
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.enrollment ? 'Save' : 'Enroll' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PlacementDrawer {
  protected readonly data = inject<PlacementData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly e = this.data.enrollment;

  protected readonly form = inject(NonNullableFormBuilder).group({
    class_id: [this.e?.class_id ?? '', Validators.required],
    section_id: [this.e?.section_id ?? ''],
    roll_no: [this.e?.roll_no ?? '', Validators.maxLength(20)],
  });
  private readonly classId = toSignal(this.form.controls.class_id.valueChanges, {
    initialValue: this.form.controls.class_id.value,
  });
  protected readonly sections = computed(() =>
    this.data.sections
      .filter((s) => s.class_id === this.classId())
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rollError = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (v.roll_no.trim() && !v.section_id) {
      this.rollError.set('Pick a section first.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.rollError.set(null);
    try {
      await this.data.save(v.class_id, v.section_id, v.roll_no.trim());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'roll_no_taken') this.rollError.set(p.detail ?? 'Taken.');
      else
        this.error.set(problemMessage(p, { codes: STUDENT_ERRORS, fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
