import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiIcon } from '../../../shared/ui/icon/icon';

/** The red message at the top of a drawer. */
@Component({
  selector: 'app-error-alert',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message(); as err) {
      <div
        role="alert"
        class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
      >
        <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
      </div>
    }
  `,
})
export class ErrorAlert {
  readonly message = input<string | null>(null);
}
