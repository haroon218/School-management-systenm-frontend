import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  input,
  TemplateRef,
} from '@angular/core';
import {
  type BellSchedule,
  cellPeriod,
  gridDays,
  gridRowCount,
  mainSchedule,
  type Period,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from '../data-access/timetable.models';

export interface WeekCell {
  day: number;
  row: number;
  period: Period;
  /** The day follows a different schedule from the row label (show its own time). */
  ownTime: boolean;
}

/**
 * The week grid (days × periods) shared by the section editor and the teacher/room views. Rows follow the
 * main schedule; days on another schedule (a short Friday) line up by position and show their own times.
 * Cell content comes from an `<ng-template let-cell>`; breaks and empty positions are drawn here.
 */
@Component({
  selector: 'app-week-grid',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="overflow-x-auto">
      <table class="w-full min-w-[44rem] table-fixed border-collapse text-sm">
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <colgroup>
          <col class="w-24" />
          @for (d of days(); track d) {
            <col />
          }
        </colgroup>
        <thead>
          <tr class="border-b border-border">
            <th
              scope="col"
              class="sticky left-0 z-[1] bg-surface px-3 py-2 text-left text-xs font-medium text-fg-muted"
            >
              Period
            </th>
            @for (d of days(); track d) {
              <th
                scope="col"
                class="px-2 py-2 text-left text-xs font-semibold text-fg"
                [class.text-primary-700]="d === highlight()"
              >
                <abbr [attr.title]="names[d]" class="no-underline">{{ short[d] }}</abbr>
                @if (dates()?.[d]; as dt) {
                  <span class="ml-1 font-normal text-fg-muted tabular-nums">{{ dt.slice(8) }}</span>
                }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row) {
            @let label = main()?.periods?.[row];
            <tr class="border-b border-border last:border-0" [class.bg-surface-2]="label?.is_break">
              <th scope="row" class="sticky left-0 z-[1] bg-inherit px-3 py-2 text-left align-top">
                @if (label) {
                  <span class="block text-xs font-medium text-fg">{{ label.name }}</span>
                  <span class="block text-[11px] text-fg-subtle tabular-nums"
                    >{{ label.start_time }}–{{ label.end_time }}</span
                  >
                }
              </th>
              @for (d of days(); track d) {
                @let p = period(d, row);
                @if (!p) {
                  <td class="bg-surface-2/60 p-1"></td>
                } @else if (p.is_break) {
                  <td
                    class="bg-surface-2 px-2 py-1.5 text-center text-xs text-fg-subtle"
                    [attr.aria-label]="p.name"
                  >
                    {{ p.name }}
                  </td>
                } @else {
                  <td class="h-16 p-1 align-top">
                    <ng-container
                      [ngTemplateOutlet]="cellTpl() ?? null"
                      [ngTemplateOutletContext]="{
                        $implicit: {
                          day: d,
                          row,
                          period: p,
                          ownTime:
                            p.id !== label?.id &&
                            (p.start_time !== label?.start_time || p.end_time !== label?.end_time),
                        },
                      }"
                    />
                  </td>
                }
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class WeekGrid {
  readonly schedules = input.required<BellSchedule[]>();
  readonly caption = input('Timetable');
  /** Day → YYYY-MM-DD, shown in the header. */
  readonly dates = input<Record<number, string> | null>(null);
  /** A weekday to emphasise (today). */
  readonly highlight = input<number | null>(null);
  protected readonly cellTpl = contentChild(TemplateRef<{ $implicit: WeekCell }>);

  protected readonly names = WEEKDAY_NAMES;
  protected readonly short = WEEKDAY_SHORT;
  protected readonly days = computed(() => gridDays(this.schedules()));
  protected readonly main = computed(() => mainSchedule(this.schedules()));
  protected readonly rows = computed(() =>
    Array.from({ length: gridRowCount(this.schedules()) }, (_, i) => i),
  );

  protected period(day: number, row: number): Period | undefined {
    return cellPeriod(this.schedules(), day, row);
  }
}
