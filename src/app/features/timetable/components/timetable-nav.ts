import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';

export const VIEW = ['timetable.timetable.view', 'timetable.timetable.manage'];
export const MANAGE = ['timetable.timetable.manage'];
export const SUBS_VIEW = [...VIEW, 'timetable.substitution.manage'];
export const SUBS = ['timetable.substitution.manage'];

/** Sub-navigation shared by the timetable pages. */
@Component({
  selector: 'app-timetable-nav',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Timetable" class="-mb-px flex gap-1 overflow-x-auto">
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
export class TimetableNav {
  protected readonly links: { label: string; link: string; perm: string[]; exact?: boolean }[] = [
    { label: 'Sections', link: '/timetable', perm: VIEW, exact: true },
    { label: 'Teachers', link: '/timetable/teachers', perm: VIEW },
    { label: 'Rooms', link: '/timetable/rooms', perm: VIEW },
    { label: 'Teacher limits', link: '/timetable/limits', perm: VIEW },
    { label: 'Substitutions', link: '/timetable/substitutions', perm: SUBS_VIEW },
    { label: 'Bell schedules', link: '/timetable/bell-schedules', perm: VIEW },
  ];
}
