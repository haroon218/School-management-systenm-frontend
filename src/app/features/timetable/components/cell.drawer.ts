import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect } from '../../../shared/ui';
import type {
  Conflict,
  LookupRoom,
  LookupStaff,
  Period,
  SlotInput,
  SubjectLoad,
} from '../data-access/timetable.models';
import { WEEKDAY_NAMES } from '../data-access/timetable.models';

export interface CellDrawerData {
  day: number;
  period: Period;
  value: SlotInput | undefined;
  subjects: SubjectLoad[];
  staff: LookupStaff[];
  rooms: LookupRoom[];
  conflicts: Conflict[];
  /** Teacher for a subject from the section's teacher assignments. */
  teacherFor: (subjectId: string) => string | null;
}

/** Closes with the lesson, `'clear'` to empty the cell, or undefined on cancel. */
export type CellDrawerResult = SlotInput | 'clear' | undefined;

/** Edit one lesson of the section grid: subject, teacher, room. */
@Component({
  selector: 'app-cell-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="names[data.day] + ' · ' + data.period.name"
      [description]="data.period.start_time + '–' + data.period.end_time"
    >
      @if (data.conflicts.length) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (c of data.conflicts; track $index) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
              {{ c.kind === 'teacher' ? 'Teacher' : 'Room' }} is busy with
              {{ c.other_class_name }} · {{ c.other_section_name }} ({{ c.other_period_name }})
            </li>
          }
        </ul>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Subject" for="cell-subject">
          <select
            uiSelect
            id="cell-subject"
            name="subject"
            [ngModel]="subject()"
            (ngModelChange)="pickSubject($event)"
          >
            <option value="">No subject (free / activity)</option>
            @for (s of data.subjects; track s.subject_id) {
              <option [value]="s.subject_id">{{ s.subject_name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="Teacher"
          for="cell-teacher"
          hint="Defaults to the subject's assigned teacher"
        >
          <select
            uiSelect
            id="cell-teacher"
            name="teacher"
            [ngModel]="teacher()"
            (ngModelChange)="teacher.set($event)"
          >
            <option value="">No teacher</option>
            @for (t of data.staff; track t.id) {
              <option [value]="t.id">
                {{ t.full_name }}{{ t.teaches ? '' : ' (non-teaching)' }}
              </option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Room" for="cell-room">
          <select
            uiSelect
            id="cell-room"
            name="room"
            [ngModel]="room()"
            (ngModelChange)="room.set($event)"
          >
            <option value="">No room</option>
            @for (r of data.rooms; track r.id) {
              <option [value]="r.id">{{ r.name }} ({{ r.code }})</option>
            }
          </select>
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer class="flex w-full items-center gap-2">
        @if (data.value) {
          <button
            uiButton
            variant="ghost"
            type="button"
            icon="trash"
            class="mr-auto text-danger"
            (click)="ref.close('clear')"
          >
            Clear
          </button>
        }
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" (click)="save()">Apply</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CellDrawer {
  protected readonly data = inject<CellDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<CellDrawerResult>>(DialogRef);
  protected readonly names = WEEKDAY_NAMES;
  protected readonly subject = signal(this.data.value?.subject_id ?? '');
  protected readonly teacher = signal(this.data.value?.employee_id ?? '');
  protected readonly room = signal(this.data.value?.room_id ?? '');

  protected pickSubject(id: string): void {
    this.subject.set(id);
    const t = id ? this.data.teacherFor(id) : null;
    if (t) this.teacher.set(t);
  }

  protected save(): void {
    const v: SlotInput = {
      weekday: this.data.day,
      period_id: this.data.period.id,
      subject_id: this.subject() || null,
      employee_id: this.teacher() || null,
      room_id: this.room() || null,
    };
    this.ref.close(v.subject_id || v.employee_id || v.room_id ? v : 'clear');
  }
}
