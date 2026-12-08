import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { customText, type CustomField, type CustomValues } from './custom-fields.models';

/** A record's custom field values as a definition list; unset values show a dash. */
@Component({
  selector: 'app-custom-fields-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows().length) {
      <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        @for (r of rows(); track r.key) {
          <div class="min-w-0">
            <dt class="text-xs text-fg-muted">{{ r.label }}</dt>
            <dd
              class="mt-0.5 break-words text-sm"
              [class.text-fg]="r.text"
              [class.text-fg-subtle]="!r.text"
            >
              {{ r.text || '—' }}
            </dd>
          </div>
        }
      </dl>
    }
  `,
})
export class CustomFieldsView {
  readonly fields = input.required<CustomField[]>();
  readonly values = input<CustomValues | null | undefined>(null);

  protected readonly rows = computed(() => {
    const v = this.values() ?? {};
    return this.fields()
      .filter((f) => f.is_active)
      .map((f) => ({ key: f.key, label: f.label, text: customText(f, v[f.key]) }));
  });
}
