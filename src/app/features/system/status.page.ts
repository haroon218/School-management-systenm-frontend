import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiButton, UiEmptyState } from '../../shared/ui';

/** 403 / 404 pages. Route data: { kind: 'forbidden' | 'not-found' } (bound via withComponentInputBinding). */
@Component({
  selector: 'app-status-page',
  imports: [RouterLink, UiButton, UiEmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-[60dvh] items-center justify-center' },
  template: `
    @if (kind() === 'forbidden') {
      <ui-empty-state
        icon="shield"
        title="You don't have access"
        description="Ask your school administrator to grant you the required role."
      >
        <a uiButton variant="outline" routerLink="/">Go home</a>
      </ui-empty-state>
    } @else {
      <ui-empty-state
        icon="search"
        title="Page not found"
        description="The page you're looking for doesn't exist or was moved."
      >
        <a uiButton variant="outline" routerLink="/">Go home</a>
      </ui-empty-state>
    }
  `,
})
export class StatusPage {
  readonly kind = input<'forbidden' | 'not-found'>('not-found');
}
