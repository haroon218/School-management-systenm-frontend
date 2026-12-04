import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiIcon } from '../../../shared/ui';

/** The list of problems shown at the top of a drawer or dialog after a failed submit. */
@Component({
  selector: 'app-adm-problems',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <ul
        role="alert"
        class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
      >
        @for (e of items(); track e) {
          <li class="flex gap-2">
            <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
          </li>
        }
      </ul>
    }
  `,
})
export class AdmProblems {
  readonly items = input.required<string[]>();
}
