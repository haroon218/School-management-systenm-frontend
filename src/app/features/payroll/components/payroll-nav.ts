import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const SALARY_VIEW = ['payroll.salary.view', 'payroll.salary.manage'];
export const SALARY_MANAGE = ['payroll.salary.manage'];
export const SETUP = ['payroll.setup.manage'];
export const ANY_PAYROLL = ['payroll.setup.manage', 'payroll.salary.view', 'payroll.salary.manage'];
export const RUN_VIEW = ['payroll.run.view', 'payroll.run.manage', 'payroll.run.approve'];
export const RUN_MANAGE = ['payroll.run.manage'];
export const RUN_APPROVE = ['payroll.run.approve'];
export const OWN = ['payroll.payslip.own'];
export const LOAN_VIEW = ['payroll.loan.manage', 'payroll.salary.view', 'payroll.salary.manage'];
export const LOAN_MANAGE = ['payroll.loan.manage'];

/** Sub-navigation shared by the payroll pages. */
@Component({
  selector: 'app-payroll-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Payroll" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="l.perm"
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          [routerLinkActiveOptions]="{ exact: l.exact }"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class PayrollNav {
  protected readonly links = [
    { label: 'Salaries', link: '/payroll', perm: SALARY_VIEW, exact: true },
    { label: 'Runs', link: '/payroll/runs', perm: RUN_VIEW, exact: false },
    { label: 'Loans', link: '/payroll/loans', perm: LOAN_VIEW, exact: true },
    { label: 'Tax', link: '/payroll/tax', perm: ANY_PAYROLL, exact: true },
    { label: 'Structures', link: '/payroll/structures', perm: ANY_PAYROLL, exact: true },
    { label: 'Components', link: '/payroll/components', perm: ANY_PAYROLL, exact: true },
    { label: 'My payslips', link: '/payroll/my', perm: OWN, exact: true },
  ];
}
