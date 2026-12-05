import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Sub-navigation shared by the hostel pages. */
@Component({
  selector: 'app-hostel-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Hostel" class="-mb-px flex gap-1 overflow-x-auto">
      @for (l of links; track l.link) {
        <a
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
export class HostelNav {
  protected readonly links = [
    { label: 'Hostels', link: '/hostel', exact: true },
    { label: 'Residents', link: '/hostel/residents', exact: false },
    { label: 'Visitors', link: '/hostel/visitors', exact: false },
    { label: 'Out-passes', link: '/hostel/outpasses', exact: false },
  ];
}
