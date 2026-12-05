import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { COMPLAINTS, PASSES, VIEW } from '../data-access/front-office.perms';

/** Sub-navigation shared by the front office pages. */
@Component({
  selector: 'app-front-office-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Front office" class="-mb-px flex gap-1 overflow-x-auto">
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
export class FrontOfficeNav {
  protected readonly links: { label: string; link: string; perm: string[] }[] = [
    { label: 'Visitors', link: '/front-office/visitors', perm: VIEW },
    { label: 'Gate passes', link: '/front-office/gate-passes', perm: PASSES },
    { label: 'Post', link: '/front-office/post', perm: VIEW },
    { label: 'Calls', link: '/front-office/calls', perm: VIEW },
    { label: 'Complaints', link: '/front-office/complaints', perm: COMPLAINTS },
  ];
}
