import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const VIEW = ['exams.exam.view', 'exams.exam.manage'];
export const MANAGE = ['exams.exam.manage'];
export const SETUP = ['exams.setup.manage'];
export const SETUP_VIEW = [...VIEW, ...SETUP];
export const MARKS = ['exams.marks.enter', 'exams.marks.approve', 'exams.exam.manage'];
export const ENTER = ['exams.marks.enter', 'exams.marks.approve'];
export const APPROVE = ['exams.marks.approve'];
export const RESULTS = ['exams.results.view', 'exams.results.manage'];
export const MANAGE_RESULTS = ['exams.results.manage'];
export const REMARK = ['exams.results.remark', 'exams.results.manage'];

/** Sub-navigation shared by the exam pages. */
@Component({
  selector: 'app-exams-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Exams" class="-mb-px flex gap-1 overflow-x-auto">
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
export class ExamsNav {
  protected readonly links: { label: string; link: string; perm: string[]; exact?: boolean }[] = [
    { label: 'Exams', link: '/exams', perm: VIEW, exact: true },
    { label: 'Mark sheets', link: '/exams/mark-sheets', perm: MARKS },
    { label: 'Combined results', link: '/exams/combined', perm: RESULTS },
    { label: 'Co-scholastic', link: '/exams/co-scholastic', perm: RESULTS },
    { label: 'Grading setup', link: '/exams/setup', perm: SETUP_VIEW },
  ];
}
