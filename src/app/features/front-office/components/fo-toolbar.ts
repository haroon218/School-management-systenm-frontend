import { ChangeDetectionStrategy, Component, OnDestroy, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';

/** The day + search row above every front office log; extra filters are projected after them. */
@Component({
  selector: 'app-fo-toolbar',
  imports: [FormsModule, UiDatePicker, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-4 flex flex-wrap items-center gap-2' },
  template: `
    <label class="sr-only" [for]="id + '-date'">Day</label>
    <ui-date-picker
      class="w-40"
      [id]="id + '-date'"
      [max]="today"
      [disabled]="dateOff()"
      [ngModel]="date()"
      (ngModelChange)="date.set($event)"
    />
    <div class="relative min-w-56 flex-1">
      <ui-icon
        name="search"
        [size]="16"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
      />
      <input
        uiInput
        class="pl-9!"
        type="search"
        [attr.aria-label]="searchLabel()"
        [placeholder]="placeholder()"
        [ngModel]="q()"
        (ngModelChange)="typed($event)"
      />
    </div>
    <ng-content />
  `,
})
export class FoToolbar implements OnDestroy {
  readonly id = `fo-${Math.random().toString(36).slice(2, 8)}`;
  readonly date = model<string | null>(todayIso());
  readonly q = model('');
  readonly searchLabel = input.required<string>();
  readonly placeholder = input('');
  /** A list that ignores the day (e.g. "inside now") greys the picker out. */
  readonly dateOff = input(false);
  protected readonly today = todayIso();
  private timer?: ReturnType<typeof setTimeout>;

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }
}
