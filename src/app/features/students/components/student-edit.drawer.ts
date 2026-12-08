import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDrawerShell, UiIcon } from '../../../shared/ui';
import {
  STUDENT_ERRORS,
  type Student,
  type StudentProfileInput,
} from '../data-access/students.models';
import { applyCustomErrors, useCustomFields } from '../../../shared/custom-fields';
import { ProfileFields, applyProfileError, profileForm, profileValue } from './profile-fields';

export interface StudentEditData {
  student: Student;
  save: (patch: Partial<StudentProfileInput>) => Promise<unknown>;
}

/** Edit a student's profile. */
@Component({
  selector: 'app-student-edit-drawer',
  imports: [ReactiveFormsModule, ProfileFields, UiButton, UiDrawerShell, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Edit ' + data.student.full_name"
      [description]="data.student.admission_no"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form (ngSubmit)="submit()" novalidate>
        <app-profile-fields [form]="form" [custom]="custom" />
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StudentEditDrawer {
  protected readonly data = inject<StudentEditData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly form = profileForm(inject(NonNullableFormBuilder), this.data.student);
  protected readonly custom = useCustomFields('student', this.data.student.custom_fields);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    const customOk = this.custom.check();
    if (this.form.invalid || !customOk) return;
    const { admission_no: _a, ...patch } = profileValue(this.form);
    this.saving.set(true);
    this.error.set(null);
    try {
      // PATCH: "" clears optional text fields on the backend.
      await this.data.save({
        ...patch,
        blood_group: patch.blood_group ?? undefined,
        category: patch.category ?? '',
        national_id: patch.national_id ?? '',
        religion: patch.religion ?? '',
        previous_school: patch.previous_school ?? '',
        medical_notes: patch.medical_notes ?? '',
        admission_date: patch.admission_date ?? undefined,
        custom_fields: this.custom.value(true),
      } as Partial<StudentProfileInput>);
      this.ref.close(true);
    } catch (e) {
      const p = applyCustomErrors(this.custom.group(), toProblem(e));
      this.error.set(
        applyProfileError(this.form, p) ?? STUDENT_ERRORS[p.code] ?? p.detail ?? 'Could not save.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
