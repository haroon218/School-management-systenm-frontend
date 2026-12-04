import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { UiIcon } from '../icon/icon';
import {
  type IsoDate,
  addDays,
  addMonths,
  formatDate,
  formatMonth,
  isValidIso,
  monthGrid,
  parseDate,
  startOfMonth,
  todayIso,
} from './date-utils';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

/**
 * Date field: type a date (2026-12-04 or 4/12/2026) or pick it from a calendar. Value is 'YYYY-MM-DD' or null.
 *   <ui-date-picker id="dob" formControlName="dob" max="2026-12-31" />
 * Calendar keys: arrows move a day/week, PageUp/PageDown a month, Home/End the week, Enter picks, Escape closes.
 */
@Component({
  selector: 'ui-date-picker',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiDatePicker), multi: true },
  ],
  host: { class: 'block', '[attr.id]': 'null' },
  template: `
    <div class="relative" cdkOverlayOrigin #origin="cdkOverlayOrigin">
      <input
        #text
        type="text"
        inputmode="numeric"
        autocomplete="off"
        [id]="id()"
        [placeholder]="placeholder()"
        [value]="label()"
        [disabled]="isDisabled()"
        [attr.aria-invalid]="invalidText() || null"
        (blur)="commit(text.value)"
        (keydown.enter)="commit(text.value); $event.preventDefault()"
        (keydown.alt.arrowdown)="openCalendar()"
        class="h-9 w-full rounded-md border border-border-strong bg-surface py-2 pr-9 pl-3 text-sm text-fg shadow-xs placeholder:text-fg-subtle transition-colors duration-150 hover:border-fg-subtle focus:border-primary-500 focus:ring-3 focus:ring-primary-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70 aria-invalid:border-danger"
      />
      <button
        type="button"
        class="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded text-fg-subtle hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none"
        aria-label="Choose date"
        [attr.aria-expanded]="open()"
        aria-haspopup="dialog"
        [disabled]="isDisabled()"
        (click)="open() ? close() : openCalendar()"
      >
        <ui-icon name="calendar" [size]="15" />
      </button>
    </div>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      cdkConnectedOverlayHasBackdrop
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="close()"
      (detach)="close()"
    >
      <div
        role="dialog"
        aria-label="Calendar"
        class="w-72 rounded-lg border border-border bg-surface p-3 shadow-lg animate-pop-in"
        (keydown.escape)="close(); text.focus()"
      >
        <div class="mb-2 flex items-center justify-between">
          <button type="button" class="nav" aria-label="Previous month" (click)="moveMonth(-1)">
            <ui-icon name="chevron-left" [size]="16" />
          </button>
          <span class="text-sm font-semibold text-fg" aria-live="polite">{{ title() }}</span>
          <button type="button" class="nav" aria-label="Next month" (click)="moveMonth(1)">
            <ui-icon name="chevron-right" [size]="16" />
          </button>
        </div>
        <div role="grid" [attr.aria-label]="title()" (keydown)="key($event)">
          <div role="row" class="grid grid-cols-7">
            @for (d of weekdays; track d) {
              <span
                role="columnheader"
                class="py-1 text-center text-[11px] font-medium text-fg-subtle"
                >{{ d }}</span
              >
            }
          </div>
          @for (row of rows(); track $index) {
            <div role="row" class="grid grid-cols-7">
              @for (d of row; track d) {
                <button
                  type="button"
                  role="gridcell"
                  [attr.data-date]="d"
                  [tabindex]="d === focus() ? 0 : -1"
                  [disabled]="outOfRange(d)"
                  [attr.aria-selected]="d === value()"
                  [attr.aria-current]="d === today ? 'date' : null"
                  [attr.aria-label]="format(d)"
                  (click)="pick(d)"
                  class="m-0.5 flex h-8 items-center justify-center rounded-md text-sm transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-30"
                  [class]="cellClass(d)"
                >
                  {{ +d.slice(8) }}
                </button>
              }
            </div>
          }
        </div>
        <div class="mt-2 flex justify-between border-t border-border pt-2">
          <button type="button" class="link" [disabled]="outOfRange(today)" (click)="pick(today)">
            Today
          </button>
          @if (value() && !required()) {
            <button type="button" class="link" (click)="pick(null)">Clear</button>
          }
        </div>
      </div>
    </ng-template>
  `,
  styles: `
    .nav {
      display: flex;
      height: 1.75rem;
      width: 1.75rem;
      align-items: center;
      justify-content: center;
      border-radius: 0.375rem;
      color: var(--color-fg-muted);
    }
    .nav:hover {
      background: var(--color-surface-2);
      color: var(--color-fg);
    }
    .link {
      border-radius: 0.25rem;
      padding: 0.125rem 0.375rem;
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--color-primary-600);
    }
    .link:hover {
      background: var(--color-surface-2);
    }
    .link:disabled {
      opacity: 0.4;
    }
  `,
})
export class UiDatePicker implements ControlValueAccessor {
  readonly id = input<string>();
  readonly placeholder = input('DD/MM/YYYY');
  readonly min = input<IsoDate>();
  readonly max = input<IsoDate>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly value = signal<IsoDate | null>(null);
  protected readonly open = signal(false);
  protected readonly focus = signal<IsoDate>(todayIso());
  protected readonly invalidText = signal(false);
  private readonly formDisabled = signal(false);
  private readonly textInput = viewChild<ElementRef<HTMLInputElement>>('text');
  protected readonly today = todayIso();
  protected readonly weekdays = WEEKDAYS;
  protected readonly positions = POSITIONS;
  protected readonly format = formatDate;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  protected readonly label = computed(() => (this.value() ? formatDate(this.value()!) : ''));
  protected readonly title = computed(() => formatMonth(this.focus()));
  protected readonly rows = computed(() => {
    const days = monthGrid(this.focus());
    return Array.from({ length: 6 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  });

  private onChange: (v: IsoDate | null) => void = () => {};
  private onTouched: () => void = () => {};

  protected outOfRange(d: IsoDate): boolean {
    return (!!this.min() && d < this.min()!) || (!!this.max() && d > this.max()!);
  }

  protected cellClass(d: IsoDate): string {
    if (d === this.value()) return 'bg-primary-600 font-semibold text-white';
    const inMonth = d.slice(0, 7) === this.focus().slice(0, 7);
    const base = inMonth ? 'text-fg hover:bg-surface-2' : 'text-fg-subtle hover:bg-surface-2';
    return d === this.today ? base + ' font-semibold ring-1 ring-primary-500/40' : base;
  }

  protected openCalendar() {
    if (this.isDisabled()) return;
    this.focus.set(this.value() ?? this.clamp(this.today));
    this.open.set(true);
    setTimeout(() => this.focusCell());
  }

  protected close() {
    this.open.set(false);
  }

  protected moveMonth(n: number) {
    this.focus.set(addMonths(this.focus(), n));
  }

  protected pick(d: IsoDate | null) {
    if (d && this.outOfRange(d)) return;
    this.set(d);
    this.close();
    this.textInput()?.nativeElement.focus();
  }

  /** Parses typed text on blur/Enter; invalid or out-of-range text is flagged and the value kept. */
  protected commit(text: string) {
    this.onTouched();
    if (!text.trim()) {
      this.invalidText.set(false);
      this.set(null);
      return;
    }
    const d = parseDate(text);
    if (!d || this.outOfRange(d)) {
      this.invalidText.set(true);
      return;
    }
    this.invalidText.set(false);
    this.set(d);
  }

  protected key(e: KeyboardEvent) {
    const moves: Record<string, () => IsoDate> = {
      ArrowLeft: () => addDays(this.focus(), -1),
      ArrowRight: () => addDays(this.focus(), 1),
      ArrowUp: () => addDays(this.focus(), -7),
      ArrowDown: () => addDays(this.focus(), 7),
      PageUp: () => addMonths(this.focus(), -1),
      PageDown: () => addMonths(this.focus(), 1),
      Home: () => addDays(this.focus(), -((new Date(this.focus()).getUTCDay() + 6) % 7)),
      End: () => addDays(this.focus(), 6 - ((new Date(this.focus()).getUTCDay() + 6) % 7)),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    this.focus.set(move());
    setTimeout(() => this.focusCell());
  }

  private focusCell() {
    document.querySelector<HTMLElement>(`[data-date="${this.focus()}"]`)?.focus();
  }

  private clamp(d: IsoDate): IsoDate {
    if (this.min() && d < this.min()!) return this.min()!;
    if (this.max() && d > this.max()!) return this.max()!;
    return d;
  }

  private set(d: IsoDate | null) {
    if (d === this.value()) return;
    this.value.set(d);
    this.onChange(d);
  }

  writeValue(v: string | null): void {
    this.value.set(isValidIso(v) ? v : null);
    if (this.value()) this.focus.set(startOfMonth(this.value()!));
  }
  registerOnChange(fn: (v: IsoDate | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.formDisabled.set(d);
  }
}
