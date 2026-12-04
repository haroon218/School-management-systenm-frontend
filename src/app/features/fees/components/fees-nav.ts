import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

const DESK = ['fees.invoice.view', 'fees.payment.create'];

/** Sub-navigation shared by the fees pages. */
@Component({
  selector: 'app-fees-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Fees" class="-mb-px flex gap-1 overflow-x-auto">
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
export class FeesNav {
  protected readonly links: {
    label: string;
    link: string;
    perm: string | string[];
    exact?: boolean;
  }[] = [
    { label: 'Overview', link: '/fees', perm: 'reports.dashboard.view', exact: true },
    { label: 'Collect', link: '/fees/collect', perm: 'fees.payment.create' },
    { label: 'Invoices', link: '/fees/invoices', perm: 'fees.invoice.view' },
    { label: 'Payments', link: '/fees/payments', perm: DESK },
    { label: 'Defaulters', link: '/fees/defaulters', perm: DESK },
    { label: 'Generate', link: '/fees/generate', perm: 'fees.invoice.create' },
    { label: 'Fee structures', link: '/fees/setup/structures', perm: 'fees.setup.view' },
    { label: 'Fee heads', link: '/fees/setup/heads', perm: 'fees.setup.view' },
    { label: 'Discount types', link: '/fees/setup/discount-types', perm: 'fees.setup.view' },
    {
      label: 'Student discounts',
      link: '/fees/discounts',
      perm: ['fees.discount.create', 'fees.discount.approve', 'fees.invoice.view'],
    },
  ];
}
