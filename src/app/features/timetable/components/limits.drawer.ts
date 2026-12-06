import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput } from '../../../shared/ui';
import {
  type BellSchedule,
  cellPeriod,
  type ConstraintInput,
  gridDays,
  gridRowCount,
  mainSchedule,
  type Period,
  slotKey,
  type TeacherConstraint,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '../data-access/timetable.models';

export interface LimitsDrawerData {
  teacher: TeacherConstraint;
  schedules: BellSchedule[];
  academicYearId: string;
}

/** Edit one teacher's daily maximum, unavailable periods and note. Closes with the input or undefined. */
@Component({
  selector: 'app-limits-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.teacher.full_name"
      [description]="data.teacher.employee_code + ' · teaching limits for this year'"
    >
      <form class="flex flex-col gap-6" novalidate (submit)="$event.preventDefault(); save()">
        <section aria-labelledby="lim-max-label">
          <h3 id="lim-max-label" class="mb-2 text-sm font-medium text-fg">Most periods a day</h3>
          <div class="flex items-center gap-2">
            <button
              uiButton
              type="button"
              variant="outline"
              size="icon"
              aria-label="One fewer"
              [disabled]="max() == null || max()! <= 1"
              (click)="step(-1)"
            >
              <span aria-hidden="true" class="text-lg leading-none">−</span>
            </button>
            <input
              uiInput
              id="lim-max"
              type="number"
              min="1"
              max="20"
              inputmode="numeric"
              class="text-center tabular-nums"
              style="width: 5rem"
              placeholder="—"
              aria-labelledby="lim-max-label"
              name="max"
              [ngModel]="max()"
              (ngModelChange)="setMax($event)"
            />
            <button
              uiButton
              type="button"
              variant="outline"
              size="icon"
              icon="plus"
              aria-label="One more"
              [disabled]="max() != null && max()! >= 20"
              (click)="step(1)"
            ></button>
            @if (max() != null) {
              <button uiButton type="button" variant="ghost" (click)="max.set(null)">
                No limit
              </button>
            }
          </div>
          <p class="mt-2 text-xs" [class]="over().length ? 'text-danger' : 'text-fg-muted'">
            @if (max() == null) {
              No daily limit. Busiest day today: {{ peak }} lesson{{ peak === 1 ? '' : 's' }}.
            } @else if (over().length) {
              Already over on {{ over().join(', ') }} — those lessons show as clashes until moved.
            } @else {
              Busiest day today: {{ peak }} of {{ max() }}.
            }
          </p>
        </section>

        <section aria-labelledby="lim-grid-label">
          <div class="mb-2 flex items-baseline justify-between gap-2">
            <h3 id="lim-grid-label" class="text-sm font-medium text-fg">Unavailable periods</h3>
            @if (off().size) {
              <button
                type="button"
                class="text-xs font-medium text-primary-600 hover:underline"
                (click)="clearAll()"
              >
                Clear all
              </button>
            }
          </div>
          <p class="mb-3 text-xs text-fg-muted">
            Tap the periods they can’t teach. Click a day to mark the whole day.
          </p>
          <div
            class="overflow-x-auto rounded-lg border border-border"
            data-testid="unavailable-grid"
          >
            <table class="w-full border-collapse text-xs">
              <thead>
                <tr class="border-b border-border bg-surface-2">
                  <th scope="col" class="px-2 py-1.5 text-left font-medium text-fg-muted">
                    <span class="sr-only">Period</span>
                  </th>
                  @for (d of days; track d) {
                    <th scope="col" class="px-0.5 py-1 text-center">
                      <button
                        type="button"
                        class="w-full rounded px-1 py-0.5 font-semibold text-fg hover:bg-surface"
                        [attr.aria-label]="'Toggle all of ' + names[d]"
                        (click)="toggleDay(d)"
                      >
                        {{ short[d] }}
                      </button>
                      <span
                        class="block text-[10px] font-normal tabular-nums"
                        [class]="
                          max() != null && load[d] > max()! ? 'text-danger' : 'text-fg-subtle'
                        "
                        [attr.title]="load[d] + ' lessons on ' + names[d]"
                        >{{ load[d] }}{{ max() != null ? '/' + max() : '' }}</span
                      >
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of rows; track row) {
                  @let label = main?.periods?.[row];
                  <tr class="border-b border-border last:border-0">
                    <th
                      scope="row"
                      class="px-2 py-1 text-left font-medium whitespace-nowrap text-fg"
                    >
                      {{ label?.name }}
                    </th>
                    @for (d of days; track d) {
                      @let p = period(d, row);
                      <td class="p-0.5 text-center">
                        @if (!p) {
                          <span class="block h-8 rounded bg-surface-2/60"></span>
                        } @else if (p.is_break) {
                          <span class="block h-8 rounded bg-surface-2" [attr.title]="p.name"></span>
                        } @else {
                          @let isOff = off().has(key(d, p));
                          <button
                            type="button"
                            class="flex h-8 w-full items-center justify-center rounded border transition-colors focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:outline-none"
                            [class]="
                              isOff
                                ? 'border-danger bg-danger-soft text-danger'
                                : 'border-transparent bg-success-soft/60 text-success hover:border-border-strong'
                            "
                            [attr.aria-pressed]="isOff"
                            [attr.aria-label]="
                              names[d] +
                              ' ' +
                              p.name +
                              ' (' +
                              p.start_time +
                              '–' +
                              p.end_time +
                              '): ' +
                              (isOff ? 'unavailable' : 'available')
                            "
                            [attr.title]="p.start_time + '–' + p.end_time"
                            (click)="toggle(d, p)"
                          >
                            <ui-icon [name]="isOff ? 'x' : 'check'" [size]="13" />
                          </button>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="mt-2 flex items-center gap-3 text-[11px] text-fg-muted">
            <span class="flex items-center gap-1"
              ><span class="size-2.5 rounded-sm bg-success-soft"></span> Available</span
            >
            <span class="flex items-center gap-1"
              ><span class="size-2.5 rounded-sm bg-danger-soft"></span> Unavailable</span
            >
            <span class="ml-auto tabular-nums">{{ off().size }} marked</span>
          </p>
        </section>

        <ui-form-field label="Note" for="lim-note" hint="Shown to whoever builds the timetable">
          <input
            uiInput
            id="lim-note"
            name="note"
            maxlength="200"
            placeholder="e.g. Part-time — leaves at 12 on Fridays"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
          />
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer class="flex w-full items-center justify-end gap-2">
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" icon="check" (click)="save()">Save limits</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LimitsDrawer {
  protected readonly data = inject<LimitsDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ConstraintInput>>(DialogRef);

  protected readonly names = WEEKDAY_NAMES;
  protected readonly short = WEEKDAY_SHORT;
  protected readonly days = gridDays(this.data.schedules);
  protected readonly main = mainSchedule(this.data.schedules);
  protected readonly rows = Array.from({ length: gridRowCount(this.data.schedules) }, (_, i) => i);
  protected readonly load = this.data.teacher.load;
  protected readonly peak = Math.max(0, ...this.data.teacher.load);

  protected readonly max = signal<number | null>(this.data.teacher.max_periods_per_day);
  protected readonly note = signal(this.data.teacher.note ?? '');
  protected readonly off = signal(
    new Set(this.data.teacher.unavailable.map((u) => slotKey(u.weekday, u.period_id))),
  );
  protected readonly over = computed(() => {
    const m = this.max();
    return m == null ? [] : this.days.filter((d) => this.load[d] > m).map((d) => this.short[d]);
  });

  protected key = (d: number, p: Period) => slotKey(d, p.id);
  protected period(d: number, row: number): Period | undefined {
    return cellPeriod(this.data.schedules, d, row);
  }

  protected setMax(v: unknown): void {
    const n = v === '' || v == null ? null : Math.round(Number(v));
    this.max.set(n == null || Number.isNaN(n) ? null : Math.min(20, Math.max(1, n)));
  }

  protected step(by: number): void {
    const cur = this.max();
    this.setMax(cur == null ? Math.max(this.peak, 1) : cur + by);
  }

  protected toggle(d: number, p: Period): void {
    const k = this.key(d, p);
    this.off.update((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  protected clearAll(): void {
    this.off.set(new Set());
  }

  protected toggleDay(d: number): void {
    const keys = this.rows
      .map((r) => this.period(d, r))
      .filter((p): p is Period => !!p && !p.is_break)
      .map((p) => this.key(d, p));
    this.off.update((s) => {
      const next = new Set(s);
      const all = keys.every((k) => next.has(k));
      for (const k of keys) {
        if (all) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  }

  protected save(): void {
    this.ref.close({
      academic_year_id: this.data.academicYearId,
      max_periods_per_day: this.max(),
      note: this.note().trim() || null,
      unavailable: [...this.off()].map((k) => {
        const [day, period_id] = k.split('|');
        return { weekday: Number(day), period_id };
      }),
    });
  }
}
