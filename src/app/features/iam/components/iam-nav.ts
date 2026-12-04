import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

/** Sub-navigation shared by the Users, Roles and Audit log pages. */
@Component({
  selector: 'app-iam-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Users and roles" class="-mb-px flex gap-1 overflow-x-auto">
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
export class IamNav {
  protected readonly links = [
    { label: 'Users', link: '/settings/users', perm: 'iam.user.view' },
    { label: 'Roles & permissions', link: '/settings/roles', perm: 'iam.role.view' },
    { label: 'Audit log', link: '/settings/audit-log', perm: 'iam.audit.view' },
  ];
}
