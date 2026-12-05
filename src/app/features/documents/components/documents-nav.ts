import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const DESIGN = ['documents.template.manage'];
export const ISSUE = ['documents.certificate.issue'];
export const REVOKE = ['documents.certificate.revoke'];
export const VIEW = ['documents.certificate.view', ...ISSUE, ...REVOKE];
export const ANY = [...DESIGN, ...VIEW];

/** Sub-navigation shared by the certificate pages. */
@Component({
  selector: 'app-documents-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Certificates" class="-mb-px flex gap-1 overflow-x-auto">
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
export class DocumentsNav {
  protected readonly links: { label: string; link: string; perm: string[] }[] = [
    { label: 'Issued register', link: '/documents/issued', perm: VIEW },
    { label: 'Templates', link: '/documents/templates', perm: [...DESIGN, ...ISSUE] },
  ];
}
