import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const APPLY = ['hr.leave.apply'];
export const STAFF = ['hr.leave.approve', 'hr.leave.manage'];
export const MANAGE = ['hr.leave.manage'];
export const ANY = ['hr.leave.apply', 'hr.leave.approve', 'hr.leave.manage'];

/** Sub-navigation shared by the leave pages. */
@Component({
  selector: 'app-leave-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Leave" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="l.perm"
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class LeaveNav {
  protected readonly links = [
    { label: 'My leave', link: '/leave', perm: APPLY },
    { label: 'Requests', link: '/leave/requests', perm: STAFF },
    { label: 'Balances', link: '/leave/balances', perm: STAFF },
    { label: 'Leave types', link: '/leave/types', perm: MANAGE },
  ];
}
