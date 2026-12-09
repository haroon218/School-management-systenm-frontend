import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  inject,
  input,
  output,
} from '@angular/core';
import { UiInput } from '../../../shared/ui';
import {
  type AttendanceStatus,
  CAME_IN,
  overtimeMinutes,
  STATUS_META,
  type StatusMeta,
} from '../data-access/attendance.models';

export interface GridRow {
  id: string;
  title: string;
  subtitle: string;
  roll?: string | null;
}

export interface GridMark {
  status: AttendanceStatus;
  remarks: string;
  /** Staff extras (D106), shown when the grid has `extras`. */
  early?: boolean;
  /** Overtime in hours as typed. */
  overtime?: string;
}

/** Status-cell colours (token-based) for the selected button. */
const ON: Record<AttendanceStatus, string> = {
  present: 'bg-success text-white border-success',
  absent: 'bg-danger text-white border-danger',
  late: 'bg-warning text-white border-warning',
  half_day: 'bg-info text-white border-info',
  leave: 'bg-primary-600 text-white border-primary-600',
  excused: 'bg-fg-muted text-surface border-fg-muted',
};

/**
 * The marking grid: one row per person with a status button group. Keyboard: on a row, press a
 * status letter (P A L H V E) to mark and move down; ↑/↓ move between rows. Presentational — the
 * page owns the marks.
 */
@Component({
  selector: 'app-mark-grid',
  imports: [UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="divide-y divide-border" role="list">
      @for (row of rows(); track row.id; let i = $index) {
        @let m = marks()[row.id];
        <li
          class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 outline-none focus-visible:bg-surface-2 sm:px-5"
          tabindex="0"
          [attr.data-row]="i"
          [attr.aria-label]="row.title + ': ' + (m ? meta[m.status].label : 'not marked')"
          (keydown)="key($event, row.id, i)"
        >
          @if (showRoll()) {
            <span class="w-7 shrink-0 text-right text-xs text-fg-subtle tabular-nums">{{
              row.roll ?? ''
            }}</span>
          }
          <span class="min-w-40 flex-1">
            <span class="block truncate text-sm font-medium text-fg">{{ row.title }}</span>
            <span class="block truncate text-xs text-fg-muted">{{ row.subtitle }}</span>
          </span>
          <span class="flex gap-1" role="radiogroup" [attr.aria-label]="'Status for ' + row.title">
            @for (s of statuses(); track s) {
              <button
                type="button"
                role="radio"
                class="h-8 min-w-8 rounded-md border px-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed"
                [class]="
                  m?.status === s
                    ? on[s]
                    : 'border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg'
                "
                [attr.aria-checked]="m?.status === s"
                [attr.aria-label]="meta[s].label"
                [attr.title]="meta[s].label + ' (' + meta[s].key.toUpperCase() + ')'"
                [disabled]="readonly()"
                tabindex="-1"
                (click)="setStatus.emit({ id: row.id, status: s })"
              >
                {{ meta[s].short }}
              </button>
            }
          </span>
          @if (m && m.status !== 'present' && !(readonly() && !m.remarks)) {
            <input
              uiInput
              class="h-8! w-full text-xs sm:ml-auto sm:w-56"
              maxlength="200"
              placeholder="Note (optional)"
              [attr.aria-label]="'Note for ' + row.title"
              [value]="m.remarks"
              [readOnly]="readonly()"
              (input)="setRemarks.emit({ id: row.id, remarks: $any($event.target).value })"
              (keydown)="$event.stopPropagation()"
            />
          }
          @if (extras() && m && cameIn(m.status) && !(readonly() && !m.early && !m.overtime)) {
            <span class="flex w-full flex-wrap items-center gap-3 sm:w-auto">
              <label class="flex items-center gap-1.5 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  class="size-4 accent-primary-600"
                  [checked]="!!m.early"
                  [disabled]="readonly()"
                  [attr.aria-label]="'Left early: ' + row.title"
                  (change)="setEarly.emit({ id: row.id, early: $any($event.target).checked })"
                  (keydown)="$event.stopPropagation()"
                />
                Left early
              </label>
              <label class="flex items-center gap-1.5 text-xs text-fg-muted">
                Overtime
                <input
                  uiInput
                  inputmode="decimal"
                  class="h-8! w-16 text-xs"
                  placeholder="0"
                  [class.border-danger]="overtimeMinutes(m.overtime ?? '') === null"
                  [attr.aria-label]="'Overtime hours: ' + row.title"
                  [attr.aria-invalid]="overtimeMinutes(m.overtime ?? '') === null"
                  [value]="m.overtime ?? ''"
                  [readOnly]="readonly()"
                  (input)="setOvertime.emit({ id: row.id, hours: $any($event.target).value })"
                  (keydown)="$event.stopPropagation()"
                />
                h
              </label>
            </span>
          }
        </li>
      }
    </ul>
  `,
})
export class MarkGrid {
  readonly rows = input.required<GridRow[]>();
  readonly marks = input.required<Record<string, GridMark | undefined>>();
  readonly statuses = input.required<AttendanceStatus[]>();
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly showRoll = input(false, { transform: booleanAttribute });
  /** Staff: "Left early" and overtime hours on rows where the person came in (D106). */
  readonly extras = input(false, { transform: booleanAttribute });
  readonly setStatus = output<{ id: string; status: AttendanceStatus }>();
  readonly setRemarks = output<{ id: string; remarks: string }>();
  readonly setEarly = output<{ id: string; early: boolean }>();
  readonly setOvertime = output<{ id: string; hours: string }>();
  protected readonly overtimeMinutes = overtimeMinutes;
  protected cameIn(s: AttendanceStatus): boolean {
    return CAME_IN.includes(s);
  }

  protected readonly meta: Record<AttendanceStatus, StatusMeta> = STATUS_META;
  protected readonly on = ON;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected key(e: KeyboardEvent, id: string, i: number): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.focusRow(i + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    const s = this.statuses().find((x) => STATUS_META[x].key === e.key.toLowerCase());
    if (!s || this.readonly()) return;
    e.preventDefault();
    this.setStatus.emit({ id, status: s });
    this.focusRow(i + 1);
  }

  private focusRow(i: number): void {
    this.host.nativeElement.querySelector<HTMLElement>(`[data-row="${i}"]`)?.focus();
  }
}
