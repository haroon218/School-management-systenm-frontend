import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const VIEW = ['comms.announcement.view', 'comms.announcement.manage'];
export const MANAGE = ['comms.announcement.manage'];
export const TEMPLATES = ['comms.template.manage'];
export const LOGS = ['comms.delivery.view'];

/** Sub-navigation shared by the communication admin pages. */
@Component({
  selector: 'app-comms-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Communication" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="l.perm"
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          [routerLinkActiveOptions]="{ exact: !!l.exact }"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class CommsNav {
  protected readonly links: { label: string; link: string; perm: string[]; exact?: boolean }[] = [
    { label: 'Notices', link: '/communication', perm: VIEW, exact: true },
    { label: 'Templates', link: '/communication/templates', perm: TEMPLATES },
    { label: 'Delivery log', link: '/communication/deliveries', perm: LOGS },
  ];
}
