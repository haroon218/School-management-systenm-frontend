import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { UiButton, UiCard, UiEmptyState, UiPageHeader } from '../../shared/ui';

/** Placeholder for modules on the roadmap (docs/product/PRODUCT_PLAN.md §5). Replace by real routes as modules ship. */
@Component({
  selector: 'app-coming-soon-page',
  imports: [RouterLink, UiButton, UiCard, UiEmptyState, UiPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header [title]="title()" />
    <ui-card>
      <ui-empty-state
        icon="clock"
        title="This module is on the roadmap"
        description="It's planned in docs/product/MODULES.md and will appear here as soon as it ships."
      >
        <a uiButton variant="outline" routerLink="/dashboard">Back to dashboard</a>
      </ui-empty-state>
    </ui-card>
  `,
})
export class ComingSoonPage {
  protected readonly title = toSignal(
    inject(ActivatedRoute).data.pipe(map((d) => (d['title'] as string) ?? 'Coming soon')),
    {
      initialValue: '',
    },
  );
}
