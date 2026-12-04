import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { UiIcon } from '../icon/icon';
import { UiSpinner } from '../spinner/spinner';

export interface ComboOption<T = string> {
  value: T;
  label: string;
  /** Secondary text (admission no., class, phone…), also searched. */
  hint?: string;
  disabled?: boolean;
}

let nextId = 0;
const POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

/**
 * Searchable single-select (ARIA 1.2 combobox + listbox). Local filtering by default; set `remote` to search
 * the server: it emits `search` (debounced 250 ms) and shows `loading` while you fetch new `options`.
 *   <ui-combobox id="cls" formControlName="classId" [options]="classOptions()" placeholder="Choose a class" />
 *   <ui-combobox remote [options]="found()" [loading]="searching()" (search)="findStudents($event)" … />
 * Keys: ↓/↑ open and move, Enter picks, Escape closes (and restores the label), Home/End jump.
 */
@Component({
  selector: 'ui-combobox',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, UiIcon, UiSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiCombobox), multi: true },
  ],
  host: { class: 'block', '[attr.id]': 'null' },
  template: `
    <div class="relative" cdkOverlayOrigin #origin="cdkOverlayOrigin">
      <input
        #box
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        [id]="id()"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId"
        [attr.aria-activedescendant]="
          open() && activeIndex() >= 0 ? listId + '-' + activeIndex() : null
        "
        [placeholder]="placeholder()"
        [disabled]="isDisabled()"
        [value]="open() ? query() : selectedLabel()"
        (input)="typed($any($event.target).value)"
        (focus)="box.select()"
        (click)="show()"
        (blur)="blurred()"
        (keydown)="key($event)"
        class="h-9 w-full rounded-md border border-border-strong bg-surface py-2 pr-14 pl-3 text-sm text-fg shadow-xs placeholder:text-fg-subtle transition-colors duration-150 hover:border-fg-subtle focus:border-primary-500 focus:ring-3 focus:ring-primary-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70"
      />
      <span class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5">
        @if (loading()) {
          <ui-spinner [size]="14" />
        } @else if (value() !== null && clearable() && !isDisabled()) {
          <button
            type="button"
            tabindex="-1"
            aria-label="Clear"
            class="flex size-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-2 hover:text-fg"
            (mousedown)="$event.preventDefault()"
            (click)="choose(null)"
          >
            <ui-icon name="x" [size]="14" />
          </button>
        }
        <ui-icon name="chevrons-up-down" [size]="14" class="pointer-events-none text-fg-subtle" />
      </span>
    </div>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayWidth]="width()"
      (overlayOutsideClick)="open.set(false)"
      (detach)="open.set(false)"
    >
      <ul
        role="listbox"
        [id]="listId"
        class="max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg animate-pop-in"
        (mousedown)="$event.preventDefault()"
      >
        @for (o of filtered(); track $index; let i = $index) {
          <li
            role="option"
            [id]="listId + '-' + i"
            [attr.aria-selected]="o.value === value()"
            [attr.aria-disabled]="o.disabled || null"
            (click)="choose(o)"
            (mousemove)="activeIndex.set(i)"
            class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm"
            [class]="optionClass(o, i)"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate">{{ o.label }}</span>
              @if (o.hint) {
                <span class="block truncate text-xs text-fg-subtle">{{ o.hint }}</span>
              }
            </span>
            @if (o.value === value()) {
              <ui-icon name="check" [size]="14" class="shrink-0 text-primary-600" />
            }
          </li>
        } @empty {
          <li class="px-2.5 py-2 text-sm text-fg-muted" role="presentation">
            {{ loading() ? 'Searching…' : query() ? 'No matches' : emptyText() }}
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class UiCombobox<T = string> implements ControlValueAccessor {
  readonly id = input<string>();
  readonly options = input<readonly ComboOption<T>[]>([]);
  readonly placeholder = input('Select…');
  readonly emptyText = input('Type to search');
  readonly remote = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly clearable = input(true, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Debounced query when `remote`. */
  readonly search = output<string>();
  /** The full option picked (or null when cleared). */
  readonly picked = output<ComboOption<T> | null>();

  protected readonly listId = `ui-combo-${nextId++}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly activeIndex = signal(-1);
  protected readonly value = signal<T | null>(null);
  /** Kept so the label survives remote option lists that no longer contain the selection. */
  protected readonly selectedLabel = signal('');
  protected readonly width = signal<number | string>('auto');
  private readonly formDisabled = signal(false);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (this.remote() || !q) return this.options();
    return this.options().filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q));
  });

  private onChange: (v: T | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // Resolve the label once options arrive for a value written before them.
    effect(() => {
      const v = this.value();
      const o = this.options().find((x) => x.value === v);
      if (o) this.selectedLabel.set(o.label);
    });
  }

  protected show() {
    if (this.isDisabled() || this.open()) return;
    this.query.set('');
    this.width.set(this.box()?.nativeElement.getBoundingClientRect().width || 'auto');
    this.open.set(true);
    this.activeIndex.set(
      Math.max(
        0,
        this.filtered().findIndex((o) => o.value === this.value()),
      ),
    );
  }

  protected typed(q: string) {
    if (!this.open()) this.show();
    this.query.set(q);
    this.activeIndex.set(this.filtered().length ? 0 : -1);
    if (this.remote()) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.search.emit(q.trim()), 250);
    }
  }

  protected key(e: KeyboardEvent) {
    const n = this.filtered().length;
    const step = (d: number) => {
      e.preventDefault();
      if (!this.open()) return this.show();
      if (!n) return;
      let i = this.activeIndex();
      for (let k = 0; k < n; k++) {
        i = (i + d + n) % n;
        if (!this.filtered()[i].disabled) break;
      }
      this.activeIndex.set(i);
      document.getElementById(`${this.listId}-${i}`)?.scrollIntoView?.({ block: 'nearest' });
    };
    switch (e.key) {
      case 'ArrowDown':
        return step(1);
      case 'ArrowUp':
        return step(-1);
      case 'Home':
        if (this.open() && n) (e.preventDefault(), this.activeIndex.set(0));
        return;
      case 'End':
        if (this.open() && n) (e.preventDefault(), this.activeIndex.set(n - 1));
        return;
      case 'Enter':
        if (this.open() && this.activeIndex() >= 0) {
          e.preventDefault();
          this.choose(this.filtered()[this.activeIndex()]);
        }
        return;
      case 'Escape':
        if (this.open()) (e.preventDefault(), this.open.set(false));
        return;
      case 'Tab':
        this.open.set(false);
    }
  }

  protected blurred() {
    this.onTouched();
    this.open.set(false);
  }

  protected optionClass(o: ComboOption<T>, i: number): string {
    if (o.disabled) return 'cursor-not-allowed text-fg-subtle';
    return i === this.activeIndex() ? 'bg-surface-2 text-fg' : 'text-fg';
  }

  protected choose(o: ComboOption<T> | null) {
    if (o?.disabled) return;
    this.open.set(false);
    this.query.set('');
    const v = o ? o.value : null;
    this.selectedLabel.set(o?.label ?? '');
    if (v !== this.value()) {
      this.value.set(v);
      this.onChange(v);
    }
    this.picked.emit(o);
  }

  writeValue(v: T | null): void {
    this.value.set(v ?? null);
    this.selectedLabel.set(this.options().find((o) => o.value === v)?.label ?? '');
  }
  registerOnChange(fn: (v: T | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.formDisabled.set(d);
  }
}
