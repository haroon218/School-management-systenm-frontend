import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const VIEW = [
  'accounts.ledger.view',
  'accounts.setup.manage',
  'accounts.journal.create',
  'accounts.journal.approve',
];
export const SETUP = ['accounts.setup.manage'];
/** May draft and edit vouchers. */
export const DRAFT = ['accounts.journal.create', 'accounts.journal.approve'];
export const SUBMIT = ['accounts.journal.create'];
export const APPROVE = ['accounts.journal.approve'];

/** Sub-navigation shared by the accounts pages. */
@Component({
  selector: 'app-accounts-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Accounts" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="view"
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
export class AccountsNav {
  protected readonly view = VIEW;
  protected readonly links = [
    { label: 'Chart of accounts', link: '/accounts' },
    { label: 'Journals', link: '/accounts/journals' },
    { label: 'Ledger', link: '/accounts/ledger' },
    { label: 'Trial balance', link: '/accounts/trial-balance' },
    { label: 'Fiscal years', link: '/accounts/fiscal-years' },
  ];
}
