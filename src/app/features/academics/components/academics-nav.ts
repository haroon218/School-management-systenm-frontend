import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

/** Sub-navigation shared by the academics pages. */
@Component({
  selector: 'app-academics-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Academics" class="-mb-px flex gap-1 overflow-x-auto">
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
export class AcademicsNav {
  protected readonly links = [
    { label: 'Classes & sections', link: '/academics/classes', perm: 'academics.structure.view' },
    { label: 'Subjects', link: '/academics/subjects', perm: 'academics.structure.view' },
    { label: 'Curriculum', link: '/academics/curriculum', perm: 'academics.structure.view' },
    {
      label: 'Teacher assignments',
      link: '/academics/assignments',
      perm: 'academics.assignment.manage',
    },
  ];
}
