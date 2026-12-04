import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiDrawerShell,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiSkeleton,
} from '../../../shared/ui';
import { TimetableApi } from '../data-access/timetable.api';
import {
  type Candidate,
  type DayLesson,
  type SubstitutionDay,
  TIMETABLE_ERRORS,
} from '../data-access/timetable.models';

export interface CoverDrawerData {
  lesson: DayLesson;
  date: string;
}

/** Pick a substitute for one lesson. Closes with the updated day. */
@Component({
  selector: 'app-cover-drawer',
  imports: [
    FormsModule,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Arrange cover"
      [description]="
        s.class_name +
        ' · ' +
        s.section_name +
        ' — ' +
        (s.subject_name || 'Activity') +
        ', ' +
        s.period_name +
        ' (' +
        s.start_time +
        '–' +
        s.end_time +
        ')'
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
      @if (!candidates()) {
        <ui-skeleton class="h-64 w-full" />
      } @else if (!candidates()!.length) {
        <ui-empty-state
          icon="users"
          title="No teachers available"
          description="Everyone else is away or the branch has no other teachers."
        />
      } @else {
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Substitute</legend>
          <ul class="divide-y divide-border rounded-lg border border-border">
            @for (c of candidates(); track c.employee_id) {
              <li>
                <label
                  class="flex cursor-pointer items-center gap-3 px-3 py-2.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
                  [class.bg-surface-2]="pick() === c.employee_id"
                >
                  <input
                    type="radio"
                    name="sub"
                    class="size-4 accent-primary-600"
                    [value]="c.employee_id"
                    [checked]="pick() === c.employee_id"
                    [disabled]="!c.free"
                    (change)="pick.set(c.employee_id)"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium text-fg">{{
                      c.full_name
                    }}</span>
                    <span class="block text-xs text-fg-muted"
                      >{{ c.periods_today }} lesson{{
                        c.periods_today === 1 ? '' : 's'
                      }}
                      today</span
                    >
                  </span>
                  @if (!c.free) {
                    <ui-badge tone="neutral">Busy</ui-badge>
                  } @else if (c.teaches_subject) {
                    <ui-badge tone="success">Teaches subject</ui-badge>
                  }
                </label>
              </li>
            }
          </ul>
        </fieldset>
        <ui-form-field
          class="mt-4"
          label="Note"
          for="cover-reason"
          hint="Optional, e.g. sick leave"
        >
          <input uiInput id="cover-reason" maxlength="200" [(ngModel)]="reason" />
        </ui-form-field>
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [disabled]="!pick()" [loading]="saving()" (click)="save()">
          Assign cover
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CoverDrawer {
  protected readonly data = inject<CoverDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<SubstitutionDay>>(DialogRef);
  private readonly api = inject(TimetableApi);
  protected readonly s = this.data.lesson.slot;
  protected readonly candidates = signal<Candidate[] | null>(null);
  protected readonly pick = signal<string | null>(
    this.data.lesson.substitution?.substitute_employee_id ?? null,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected reason = this.data.lesson.substitution?.reason ?? '';

  constructor() {
    this.api.candidates(this.s.id, this.data.date).subscribe({
      next: (c) => {
        this.candidates.set(c);
        if (!this.pick()) this.pick.set(c.find((x) => x.free)?.employee_id ?? null);
      },
      error: (e) => {
        this.candidates.set([]);
        const p = toProblem(e);
        this.error.set(TIMETABLE_ERRORS[p.code] ?? p.detail ?? 'Couldn’t load teachers.');
      },
    });
  }

  protected async save(): Promise<void> {
    const who = this.pick();
    if (!who) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const day = await firstValueFrom(
        this.api.substitute({
          slot_id: this.s.id,
          date: this.data.date,
          substitute_employee_id: who,
          reason: this.reason.trim() || undefined,
        }),
      );
      this.ref.close(day);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(TIMETABLE_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
