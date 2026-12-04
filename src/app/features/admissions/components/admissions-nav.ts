import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const ENQUIRY = ['admissions.enquiry.manage'];
export const VIEW = [
  'admissions.application.view',
  'admissions.application.manage',
  'admissions.application.decide',
];
export const MANAGE = ['admissions.application.manage'];
export const DECIDE = ['admissions.application.decide'];
export const SETUP = ['admissions.setup.manage'];
export const ANY = [...ENQUIRY, ...VIEW, ...SETUP];

/** Sub-navigation shared by the admissions pages. */
@Component({
  selector: 'app-admissions-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Admissions" class="-mb-px flex gap-1 overflow-x-auto">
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
export class AdmissionsNav {
  protected readonly links: { label: string; link: string; perm: string[] }[] = [
    { label: 'Enquiries', link: '/admissions/enquiries', perm: ENQUIRY },
    { label: 'Applications', link: '/admissions/applications', perm: VIEW },
    { label: 'Seats', link: '/admissions/seats', perm: VIEW },
    { label: 'Online form', link: '/admissions/form', perm: SETUP },
  ];
}
