import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  forwardRef,
  input,
  model,
  signal,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

let nextId = 0;

/**
 * On/off toggle (`role="switch"`). Works with reactive forms or `[(checked)]`.
 *   <ui-switch formControlName="isActive">Active</ui-switch>
 *   <ui-switch [(checked)]="notify" description="Email parents when an invoice is issued">Notify</ui-switch>
 * Keyboard: Space / Enter toggles (native button).
 */
@Component({
  selector: 'ui-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiSwitch), multi: true }],
  host: { class: 'inline-flex items-start gap-3' },
  template: `
    <button
      type="button"
      role="switch"
      [id]="id"
      [attr.aria-checked]="checked()"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-describedby]="description() ? id + '-desc' : null"
      [disabled]="isDisabled()"
      (click)="toggle()"
      (blur)="onTouched()"
      class="relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
      [class]="checked() ? 'bg-primary-600' : 'bg-border-strong'"
    >
      <span
        class="pointer-events-none inline-block size-4 rounded-full bg-white shadow-sm transition-transform duration-150"
        [class]="checked() ? 'translate-x-4' : 'translate-x-0.5'"
      ></span>
    </button>
    <span class="flex flex-col">
      <span [id]="id + '-label'" class="text-sm text-fg select-none" (click)="toggle()"
        ><ng-content
      /></span>
      @if (description()) {
        <span [id]="id + '-desc'" class="text-xs text-fg-muted">{{ description() }}</span>
      }
    </span>
  `,
})
export class UiSwitch implements ControlValueAccessor {
  readonly checked = model(false);
  readonly description = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  protected readonly id = `ui-switch-${nextId++}`;
  private readonly formDisabled = signal(false);
  protected readonly isDisabled = () => this.disabled() || this.formDisabled();
  private onChange: (v: boolean) => void = () => {};
  protected onTouched: () => void = () => {};

  protected toggle() {
    if (this.isDisabled()) return;
    this.checked.set(!this.checked());
    this.onChange(this.checked());
  }

  writeValue(v: boolean | null): void {
    this.checked.set(!!v);
  }
  registerOnChange(fn: (v: boolean) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.formDisabled.set(d);
  }
}
