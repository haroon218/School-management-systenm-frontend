import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  model,
} from '@angular/core';
import { UiIcon } from '../icon/icon';

export interface Step {
  label: string;
  description?: string;
}

/**
 * Progress through a multi-step flow (wizards: admission, invoice generation, import). The page renders the
 * current step's content itself; the stepper shows where the user is and, if `navigable`, lets them go back.
 *   <ui-stepper [steps]="steps" [(active)]="step" navigable />
 *   @switch (step()) { @case (0) { … } @case (1) { … } }
 * Completed steps (index < active) can be clicked when navigable; later steps never can.
 */
@Component({
  selector: 'ui-stepper',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ol class="flex items-start gap-2" [attr.aria-label]="label()">
      @for (s of steps(); track s.label; let i = $index; let last = $last) {
        <li
          class="flex min-w-0 flex-1 items-start gap-2"
          [attr.aria-current]="i === active() ? 'step' : null"
        >
          <button
            type="button"
            class="group flex min-w-0 items-start gap-2.5 rounded-md text-left outline-none focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default"
            [disabled]="!canGo(i)"
            (click)="active.set(i)"
          >
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-150"
              [class]="circle(i)"
            >
              @if (i < active()) {
                <ui-icon name="check" [size]="14" />
              } @else {
                {{ i + 1 }}
              }
            </span>
            <span class="hidden min-w-0 flex-col sm:flex">
              <span
                class="truncate text-sm font-medium"
                [class]="i <= active() ? 'text-fg' : 'text-fg-muted'"
                >{{ s.label }}</span
              >
              @if (s.description) {
                <span class="truncate text-xs text-fg-subtle">{{ s.description }}</span>
              }
            </span>
            <span class="sr-only">{{ status(i) }}</span>
          </button>
          @if (!last) {
            <span
              class="mt-3.5 h-px min-w-4 flex-1"
              [class]="i < active() ? 'bg-primary-500' : 'bg-border'"
            ></span>
          }
        </li>
      }
    </ol>
    <p class="mt-2 text-sm font-medium text-fg sm:hidden">
      Step {{ active() + 1 }} of {{ steps().length }} · {{ current()?.label }}
    </p>
  `,
})
export class UiStepper {
  readonly steps = input.required<readonly Step[]>();
  readonly active = model(0);
  readonly navigable = input(false, { transform: booleanAttribute });
  readonly label = input('Progress');
  protected readonly current = computed(() => this.steps()[this.active()]);

  protected canGo(i: number) {
    return this.navigable() && i < this.active();
  }

  protected circle(i: number) {
    if (i < this.active()) return 'border-primary-600 bg-primary-600 text-white';
    if (i === this.active())
      return 'border-primary-600 bg-surface text-primary-600 ring-3 ring-primary-500/15';
    return 'border-border-strong bg-surface text-fg-muted';
  }

  protected status(i: number) {
    return i < this.active() ? '(completed)' : i === this.active() ? '(current)' : '';
  }
}
