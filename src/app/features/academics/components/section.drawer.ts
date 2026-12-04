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
import type {
  RoomOption,
  SchoolClass,
  Section,
  SectionInput,
  Teacher,
} from '../data-access/academics.models';
import { applyError, fieldError } from './form-error';

export interface SectionDrawerData {
  cls: SchoolClass;
  section: Section | null;
  yearName: string;
  suggestedName: string;
  rooms: RoomOption[];
  /** Empty when the user can't assign class teachers (or can't see staff). */
  teachers: Teacher[];
  canAssign: boolean;
  save: (id: string | null, input: Partial<SectionInput>) => Promise<Section>;
  setClassTeacher: (sectionId: string, employeeId: string | null) => Promise<unknown>;
}

/** Add / edit a section of a class in the current academic year (+ room, class teacher). */
@Component({
  selector: 'app-section-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="
        data.section
          ? 'Edit section ' + data.cls.name + ' ' + data.section.name
          : 'Add section to ' + data.cls.name
      "
      [description]="'Academic year ' + data.yearName + '.'"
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
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field
            label="Name"
            for="sec-name"
            required
            [error]="err('name')"
            hint="e.g. A, Blue, Morning"
          >
            <input uiInput id="sec-name" formControlName="name" />
          </ui-form-field>
          <ui-form-field
            label="Capacity"
            for="sec-cap"
            [error]="err('capacity')"
            hint="Seats; blank = no limit"
          >
            <input
              uiInput
              id="sec-cap"
              type="number"
              min="1"
              max="1000"
              formControlName="capacity"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Room" for="sec-room" [error]="err('room')">
          <select uiSelect id="sec-room" formControlName="room">
            <option value="">No fixed room</option>
            @for (r of data.rooms; track r.id) {
              <option [value]="r.id">
                {{ r.name }} ({{ r.code }}){{ r.capacity ? ' · ' + r.capacity + ' seats' : '' }}
              </option>
            }
          </select>
        </ui-form-field>
        @if (data.canAssign) {
          <ui-form-field
            label="Class teacher"
            for="sec-ct"
            [error]="teacherError()"
            hint="Takes attendance and writes report-card remarks."
          >
            <select uiSelect id="sec-ct" formControlName="teacher">
              <option value="">Not assigned</option>
              @for (t of data.teachers; track t.id) {
                <option [value]="t.id">
                  {{ t.full_name }}{{ t.designation_name ? ' · ' + t.designation_name : '' }}
                </option>
              }
            </select>
          </ui-form-field>
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.section ? 'Save' : 'Add section' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SectionDrawer {
  protected readonly data = inject<SectionDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly s = this.data.section;

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [
      this.s?.name ?? this.data.suggestedName,
      [Validators.required, Validators.maxLength(30)],
    ],
    capacity: [
      this.s?.capacity?.toString() ?? '',
      [Validators.min(1), Validators.max(1000), Validators.pattern(/^\d*$/)],
    ],
    room: [this.s?.room_id ?? ''],
    teacher: [this.s?.class_teacher_id ?? ''],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly teacherError = signal<string | null>(null);
  /** Set once the section exists, so a retry after a class-teacher error updates instead of re-creating. */
  private savedId = this.s?.id ?? null;
  private savedTeacher = this.s?.class_teacher_id ?? null;

  protected err(name: 'name' | 'capacity' | 'room'): string | null {
    return fieldError(this.form.controls[name]);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.teacherError.set(null);
    const cap = String(v.capacity).trim();
    try {
      const saved = await this.data.save(this.savedId, {
        class_id: this.data.cls.id,
        name: v.name.trim(),
        capacity: cap ? Number(cap) : null,
        room_id: v.room || null,
      });
      this.savedId = saved.id;
      const teacher = v.teacher || null;
      if (this.data.canAssign && teacher !== this.savedTeacher) {
        await this.data.setClassTeacher(saved.id, teacher);
        this.savedTeacher = teacher;
      }
      this.ref.close(true);
    } catch (e) {
      this.error.set(
        applyError(
          this.form,
          e,
          {
            section_name_taken: 'name',
            room_branch_mismatch: 'room',
            not_teaching_staff: 'teacher',
            employee_inactive: 'teacher',
            employee_branch_mismatch: 'teacher',
          },
          'Could not save the section.',
        ),
      );
      const t = this.form.controls.teacher;
      if (t.hasError('server')) this.teacherError.set(t.getError('server') as string);
    } finally {
      this.saving.set(false);
    }
  }
}
