import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
} from '../../../shared/ui';
import {
  type BellSchedule,
  minutes,
  type PeriodInput,
  scheduleErrors,
  TIMETABLE_ERRORS,
  WEEK_ORDER,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '../data-access/timetable.models';

export interface ScheduleDrawerData {
  schedule: BellSchedule | null;
  /** Days other schedules already cover. */
  taken: number[];
  save: (input: { name: string; weekdays: number[]; periods: PeriodInput[] }) => Promise<unknown>;
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Create or edit a bell schedule: its days and its periods in order. */
@Component({
  selector: 'app-schedule-drawer',
  imports: [FormsModule, UiButton, UiCheckbox, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.schedule ? 'Edit ' + data.schedule.name : 'New bell schedule'"
      description="Periods keep their identity when you rename or retime them, so timetables stay intact."
    >
      @if (errors().length && tried()) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of errors(); track e) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
            </li>
          }
        </ul>
      }
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field label="Name" for="bs-name" required hint="e.g. Regular, Friday, Exam days">
          <input
            uiInput
            id="bs-name"
            name="name"
            maxlength="60"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
        </ui-form-field>
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Days</legend>
          <div class="flex flex-wrap gap-1.5">
            @for (d of order; track d) {
              <button
                type="button"
                class="h-9 min-w-12 rounded-md border px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                [class]="
                  days().includes(d)
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-border bg-surface text-fg-muted hover:bg-surface-2'
                "
                [attr.aria-pressed]="days().includes(d)"
                [attr.aria-label]="names[d]"
                [attr.title]="
                  data.taken.includes(d) ? names[d] + ' follows another schedule' : names[d]
                "
                [disabled]="data.taken.includes(d)"
                (click)="toggleDay(d)"
              >
                {{ short[d] }}
              </button>
            }
          </div>
        </fieldset>
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Periods</legend>
          <ol class="flex flex-col gap-2">
            @for (p of periods(); track $index; let i = $index; let last = $last) {
              <li
                class="grid grid-cols-[1fr_auto] gap-2 rounded-lg border border-border p-2.5"
                [class.bg-surface-2]="p.is_break"
              >
                <div class="grid grid-cols-[minmax(0,1fr)_6.5rem_6.5rem] gap-2">
                  <input
                    uiInput
                    [attr.aria-label]="'Period ' + (i + 1) + ' name'"
                    [name]="'n' + i"
                    maxlength="40"
                    [ngModel]="p.name"
                    (ngModelChange)="patch(i, { name: $event })"
                  />
                  <input
                    uiInput
                    type="time"
                    [attr.aria-label]="(p.name || 'Period ' + (i + 1)) + ' start'"
                    [name]="'s' + i"
                    [ngModel]="p.start_time"
                    (ngModelChange)="patch(i, { start_time: $event })"
                  />
                  <input
                    uiInput
                    type="time"
                    [attr.aria-label]="(p.name || 'Period ' + (i + 1)) + ' end'"
                    [name]="'e' + i"
                    [ngModel]="p.end_time"
                    (ngModelChange)="patch(i, { end_time: $event })"
                  />
                  <label class="col-span-3 flex items-center gap-2 text-xs text-fg-muted">
                    <input
                      type="checkbox"
                      uiCheckbox
                      [name]="'b' + i"
                      [ngModel]="p.is_break"
                      (ngModelChange)="patch(i, { is_break: $event })"
                    />
                    Break (no lessons)
                  </label>
                </div>
                <div class="flex flex-col gap-1">
                  <button
                    uiButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    icon="arrow-up"
                    [attr.aria-label]="'Move ' + (p.name || 'period') + ' up'"
                    [disabled]="i === 0"
                    (click)="move(i, -1)"
                  ></button>
                  <button
                    uiButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    icon="arrow-down"
                    [attr.aria-label]="'Move ' + (p.name || 'period') + ' down'"
                    [disabled]="last"
                    (click)="move(i, 1)"
                  ></button>
                  <button
                    uiButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Remove ' + (p.name || 'period')"
                    (click)="removeAt(i)"
                  ></button>
                </div>
              </li>
            }
          </ol>
          <div class="mt-2 flex gap-2">
            <button
              uiButton
              type="button"
              variant="outline"
              size="sm"
              icon="plus"
              (click)="add(false)"
            >
              Add period
            </button>
            <button
              uiButton
              type="button"
              variant="ghost"
              size="sm"
              icon="plus"
              (click)="add(true)"
            >
              Add break
            </button>
          </div>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          Save schedule
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ScheduleDrawer {
  protected readonly data = inject<ScheduleDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly order = WEEK_ORDER;
  protected readonly names = WEEKDAY_NAMES;
  protected readonly short = WEEKDAY_SHORT;

  protected readonly name = signal(this.data.schedule?.name ?? '');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** A new schedule starts on the working week (Mon–Fri) minus the days other schedules already cover. */
  protected readonly days = signal<number[]>(
    this.data.schedule?.weekdays ?? [1, 2, 3, 4, 5].filter((d) => !this.data.taken.includes(d)),
  );
  protected readonly periods = signal<PeriodInput[]>(
    this.data.schedule?.periods.map((p) => ({
      id: p.id,
      name: p.name,
      start_time: p.start_time,
      end_time: p.end_time,
      is_break: p.is_break,
    })) ?? [{ name: 'Period 1', start_time: '08:00', end_time: '08:40', is_break: false }],
  );
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly errors = computed(() => [
    ...scheduleErrors({ name: this.name(), weekdays: this.days(), periods: this.periods() }),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  protected toggleDay(d: number): void {
    this.days.update((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));
  }

  protected patch(i: number, p: Partial<PeriodInput>): void {
    this.serverError.set(null);
    this.periods.update((ps) => ps.map((x, k) => (k === i ? { ...x, ...p } : x)));
  }

  protected move(i: number, by: number): void {
    this.periods.update((ps) => {
      const next = [...ps];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  }

  protected removeAt(i: number): void {
    this.periods.update((ps) => ps.filter((_, k) => k !== i));
  }

  protected add(isBreak: boolean): void {
    const ps = this.periods();
    const last = ps.at(-1);
    const start = last && /^\d{2}:\d{2}$/.test(last.end_time) ? minutes(last.end_time) : 8 * 60;
    const lessons = ps.filter((p) => !p.is_break).length;
    this.periods.set([
      ...ps,
      {
        name: isBreak ? 'Break' : `Period ${lessons + 1}`,
        start_time: hhmm(start),
        end_time: hhmm(start + (isBreak ? 20 : 40)),
        is_break: isBreak,
      },
    ]);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.errors().length) return this.showErrors();
    this.saving.set(true);
    try {
      await this.data.save({
        name: this.name().trim(),
        weekdays: this.days(),
        periods: this.periods(),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(TIMETABLE_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
      this.showErrors();
    } finally {
      this.saving.set(false);
    }
  }

  /** The error list sits above the form; bring it into view when a save is blocked. */
  private showErrors(): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector('[role=alert]')
          ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      { injector: this.injector },
    );
  }
}
