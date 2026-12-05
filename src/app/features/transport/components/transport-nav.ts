import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { BOARD, RIDERS, ROUTES, VIEW } from '../data-access/transport.perms';

/** Sub-navigation shared by the transport pages. */
@Component({
  selector: 'app-transport-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Transport" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="l.perm"
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class TransportNav {
  protected readonly links: { label: string; link: string; perm: string[] }[] = [
    { label: 'Routes', link: '/transport/routes', perm: ROUTES },
    { label: 'Riders', link: '/transport/riders', perm: RIDERS },
    { label: 'Boarding', link: '/transport/boarding', perm: BOARD },
    { label: 'Vehicles', link: '/transport/vehicles', perm: VIEW },
    { label: 'Crew', link: '/transport/crew', perm: VIEW },
  ];
}
