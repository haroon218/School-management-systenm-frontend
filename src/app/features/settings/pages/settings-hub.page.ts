import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiBadge, UiIcon, UiPageHeader } from '../../../shared/ui';
import { SETTINGS_SECTIONS } from '../settings.sections';

/** /settings — cards linking to each settings section the user may open. */
@Component({
  selector: 'app-settings-hub-page',
  imports: [RouterLink, UiBadge, UiIcon, UiPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Settings"
      [description]="'Set up ' + (ctx.tenant()?.name ?? 'your school') + ' the way it runs.'"
      [breadcrumbs]="[{ label: 'Administration' }, { label: 'Settings' }]"
    />
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      @for (s of sections(); track s.link) {
        @if (s.soon) {
          <div
            class="flex gap-4 rounded-xl border border-dashed border-border bg-surface p-5 opacity-70"
            aria-disabled="true"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-subtle"
            >
              <ui-icon [name]="s.icon" [size]="20" />
            </span>
            <div class="min-w-0">
              <p class="flex items-center gap-2 font-medium text-fg">
                {{ s.title }} <ui-badge>Soon</ui-badge>
              </p>
              <p class="mt-1 text-sm text-fg-muted">{{ s.description }}</p>
            </div>
          </div>
        } @else {
          <a
            [routerLink]="s.link"
            class="group flex gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs transition hover:border-primary-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300"
            >
              <ui-icon [name]="s.icon" [size]="20" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="font-medium text-fg">{{ s.title }}</p>
              <p class="mt-1 text-sm text-fg-muted">{{ s.description }}</p>
            </div>
            <ui-icon
              name="chevron-right"
              [size]="16"
              class="mt-1 text-fg-subtle transition group-hover:translate-x-0.5 group-hover:text-fg"
            />
          </a>
        }
      }
    </div>
  `,
})
export class SettingsHubPage {
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  protected readonly sections = computed(() =>
    SETTINGS_SECTIONS.filter((s) => this.auth.canAny(s.permissions)),
  );
}
