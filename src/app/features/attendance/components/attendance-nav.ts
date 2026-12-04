import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const VIEW = [
  'attendance.student.view',
  'attendance.student.manage',
  'attendance.section.update',
];
export const MARK = ['attendance.student.manage', 'attendance.section.update'];
export const STAFF = ['attendance.staff.view', 'attendance.staff.manage'];

/** Sub-navigation shared by the attendance pages. */
@Component({
  selector: 'app-attendance-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Attendance" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
          *hasPermission="l.perm"
          [routerLink]="l.link"
          routerLinkActive="!border-primary-600 !text-fg"
          [routerLinkActiveOptions]="{ exact: !!l.exact }"
          queryParamsHandling="preserve"
          ariaCurrentWhenActive="page"
          class="border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors hover:text-fg"
          >{{ l.label }}</a
        >
      }
    </nav>
  `,
})
export class AttendanceNav {
  protected readonly links: { label: string; link: string; perm: string[]; exact?: boolean }[] = [
    { label: 'Today', link: '/attendance', perm: VIEW, exact: true },
    { label: 'Mark', link: '/attendance/mark', perm: MARK },
    { label: 'Monthly register', link: '/attendance/register', perm: VIEW },
    { label: 'Staff', link: '/attendance/staff', perm: STAFF },
  ];
}
