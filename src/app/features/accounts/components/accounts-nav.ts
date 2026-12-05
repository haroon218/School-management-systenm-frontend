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
/** Bills, vendors, payments and other income (D054). */
export const EXPENSE = ['accounts.expense.manage'];
export const EXPENSE_APPROVE = ['accounts.expense.approve'];
export const EXPENSE_DRAFT = [...EXPENSE, ...EXPENSE_APPROVE];
export const EXPENSE_VIEW = ['accounts.ledger.view', ...EXPENSE_DRAFT];
/** Anyone who sees some part of accounts. */
export const ANY = [...VIEW, ...EXPENSE_DRAFT];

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
          *hasPermission="l.perms"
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
  protected readonly links = [
    { label: 'Chart of accounts', link: '/accounts', perms: VIEW },
    { label: 'Journals', link: '/accounts/journals', perms: VIEW },
    { label: 'Bills', link: '/accounts/bills', perms: EXPENSE_VIEW },
    { label: 'Other income', link: '/accounts/income', perms: EXPENSE_VIEW },
    { label: 'Vendors', link: '/accounts/vendors', perms: EXPENSE_VIEW },
    { label: 'Bank & cash', link: '/accounts/money', perms: EXPENSE_VIEW },
    { label: 'Ledger', link: '/accounts/ledger', perms: VIEW },
    { label: 'Trial balance', link: '/accounts/trial-balance', perms: VIEW },
    { label: 'Reports', link: '/accounts/reports', perms: VIEW },
    { label: 'Budgets', link: '/accounts/budgets', perms: VIEW },
    { label: 'Reconcile', link: '/accounts/reconcile', perms: VIEW },
    { label: 'Fiscal years', link: '/accounts/fiscal-years', perms: VIEW },
  ];
}
