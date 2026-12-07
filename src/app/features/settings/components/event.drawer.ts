import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { BranchSummary } from '../../../core/auth/auth.models';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import {
  EVENT_TYPES,
  type CalendarEvent,
  type EventInput,
  type EventType,
} from '../data-access/setup.models';
import { problemMessage } from '../../../core/http/problem';

export interface EventDrawerData {
  event: CalendarEvent | null;
  /** Prefill for a new event (the clicked day). */
  date?: string;
  branches: BranchSummary[];
  branchId: string | null;
  save: (id: string | null, input: EventInput) => Promise<unknown>;
  remove: (id: string) => Promise<boolean>;
}

/** Add / edit / delete a calendar entry. Holidays and vacations close the school by default. */
@Component({
  selector: 'app-event-drawer',
  imports: [
    ReactiveFormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.event ? 'Edit calendar entry' : 'Add to calendar'"
      description="Closed days are skipped by attendance and fee due dates."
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
        <ui-form-field label="Title" for="ev-title" required [error]="titleError()">
          <input uiInput id="ev-title" formControlName="title" placeholder="Eid holidays" />
        </ui-form-field>
        <ui-form-field label="Type" for="ev-type">
          <select uiSelect id="ev-type" formControlName="type" (change)="typeChanged()">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="From" for="ev-start" required>
            <ui-date-picker id="ev-start" formControlName="start_date" />
          </ui-form-field>
          <ui-form-field label="To" for="ev-end" required [error]="rangeError()">
            <ui-date-picker id="ev-end" formControlName="end_date" />
          </ui-form-field>
        </div>
        @if (data.branches.length > 1) {
          <ui-form-field label="Applies to" for="ev-branch">
            <select uiSelect id="ev-branch" formControlName="branch_id">
              <option value="">All branches</option>
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }} only</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-switch formControlName="closed" description="No classes; attendance isn't taken.">
          School is closed
        </ui-switch>
        <ui-form-field label="Notes" for="ev-desc">
          <textarea uiInput id="ev-desc" rows="3" formControlName="description"></textarea>
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer class="flex w-full items-center gap-2">
        @if (data.event) {
          <button
            uiButton
            variant="ghost"
            type="button"
            icon="trash"
            class="mr-auto text-danger"
            (click)="remove()"
          >
            Delete
          </button>
        }
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EventDrawer {
  protected readonly data = inject<EventDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly types = EVENT_TYPES;
  private readonly e = this.data.event;

  protected readonly form = inject(NonNullableFormBuilder).group({
    title: [
      this.e?.title ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(160)],
    ],
    type: [(this.e?.type ?? 'holiday') as EventType],
    start_date: [this.e?.start_date ?? this.data.date ?? '', Validators.required],
    end_date: [this.e?.end_date ?? this.data.date ?? '', Validators.required],
    branch_id: [this.e ? (this.e.branch_id ?? '') : ''],
    closed: [this.e ? !this.e.is_working_day : true],
    description: [this.e?.description ?? '', Validators.maxLength(2000)],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected typeChanged(): void {
    const t = EVENT_TYPES.find((x) => x.value === this.form.controls.type.value);
    this.form.controls.closed.setValue(!!t?.closed);
  }

  protected titleError(): string | null {
    const c = this.form.controls.title;
    if (!c.touched || c.valid) return null;
    return c.hasError('required') ? 'Required.' : 'Use 2–160 characters.';
  }

  protected rangeError(): string | null {
    const { start_date, end_date } = this.form.getRawValue();
    if (!this.form.touched) return null;
    if (!start_date || !end_date) return 'Pick both dates.';
    return end_date < start_date ? 'Must be on or after the start.' : null;
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.rangeError()) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.e?.id ?? null, {
        title: v.title.trim(),
        type: v.type,
        start_date: v.start_date,
        end_date: v.end_date,
        branch_id: v.branch_id || null,
        is_working_day: !v.closed,
        description: v.description.trim() || null,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { fallback: 'Could not save.' }));
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    if (this.e && (await this.data.remove(this.e.id))) this.ref.close(true);
  }
}
