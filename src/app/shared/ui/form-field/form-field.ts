import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  booleanAttribute,
  inject,
  input,
} from '@angular/core';

let nextId = 0;

/**
 * Label + control + hint/error wrapper. Pass the control's id via `for`.
 *   <ui-form-field label="Email" for="email" [error]="emailError()">
 *     <input uiInput id="email" type="email" formControlName="email" />
 *   </ui-form-field>
 */
@Component({
  selector: 'ui-form-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5' },
  template: `
    @if (label()) {
      <label [attr.for]="for()" class="text-xs font-medium text-fg">
        {{ label() }}
        @if (required()) {
          <span class="text-danger" aria-hidden="true">*</span>
        }
      </label>
    }
    <ng-content />
    @if (error()) {
      <p class="text-xs text-danger" role="alert" [id]="describedBy">{{ error() }}</p>
    } @else if (hint()) {
      <p class="text-xs text-fg-subtle" [id]="describedBy">{{ hint() }}</p>
    }
  `,
})
export class UiFormField {
  readonly label = input<string>();
  readonly for = input<string>();
  readonly hint = input<string>();
  readonly error = input<string | null>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly describedBy = `ff-desc-${nextId++}`;
}

const CONTROL =
  'w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-fg shadow-xs ' +
  'placeholder:text-fg-subtle transition-colors duration-150 ' +
  'hover:border-fg-subtle focus:border-primary-500 focus:outline-none focus:ring-3 focus:ring-primary-500/20 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70 ' +
  'aria-invalid:border-danger aria-invalid:focus:ring-danger/20';

/** <input uiInput /> and <textarea uiInput /> — styled native text controls. */
@Directive({
  selector: 'input[uiInput], textarea[uiInput]',
  host: { '[class]': 'cls' },
})
export class UiInput {
  private readonly isTextarea = inject(ElementRef).nativeElement.tagName === 'TEXTAREA';
  protected readonly cls = CONTROL + (this.isTextarea ? ' min-h-20 py-2' : ' h-9 py-2');
}

/** <select uiSelect> — styled native select (best a11y + mobile UX for short lists). */
@Directive({
  selector: 'select[uiSelect]',
  host: {
    '[class]': 'cls',
    style:
      "background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2394a3b8' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\");background-repeat:no-repeat;background-position:right .6rem center",
  },
})
export class UiSelect {
  protected readonly cls = CONTROL + ' h-9 appearance-none pr-9';
}

/** <input type="checkbox" uiCheckbox /> */
@Directive({
  selector: 'input[type=checkbox][uiCheckbox]',
  host: {
    class:
      'size-4 cursor-pointer rounded border-border-strong text-primary-600 accent-primary-600 focus-visible:outline-2 focus-visible:outline-ring',
  },
})
export class UiCheckbox {}
