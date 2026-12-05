import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiIcon } from '../../../shared/ui/icon/icon';

/** The red "allergies / conditions" strip shown wherever a student is being treated. */
@Component({
  selector: 'app-alert-banner',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (allergies().length || conditions().length) {
      <div
        role="note"
        data-testid="health-alert"
        class="flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
      >
        <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
        <div>
          @if (allergies().length) {
            <div><span class="font-semibold">Allergies:</span> {{ allergies().join(', ') }}</div>
          }
          @if (conditions().length) {
            <div><span class="font-semibold">Conditions:</span> {{ conditions().join(', ') }}</div>
          }
          @if (medications()) {
            <div><span class="font-semibold">Medication:</span> {{ medications() }}</div>
          }
        </div>
      </div>
    }
  `,
})
export class AlertBanner {
  readonly allergies = input<string[]>([]);
  readonly conditions = input<string[]>([]);
  readonly medications = input('');
}
