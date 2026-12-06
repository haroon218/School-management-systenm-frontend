import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Sub-navigation shared by the inventory pages. */
@Component({
  selector: 'app-inventory-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-5 block border-b border-border' },
  template: `
    <nav aria-label="Inventory" class="-mb-px flex gap-1 overflow-x-auto">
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
export class InventoryNav {
  protected readonly links = [
    { label: 'Items', link: '/inventory', exact: true },
    { label: 'Stock entries', link: '/inventory/entries', exact: false },
    { label: 'Purchase orders', link: '/inventory/purchase-orders', exact: false },
    { label: 'Store sales', link: '/inventory/sales', exact: false },
    { label: 'Fixed assets', link: '/inventory/assets', exact: false },
    { label: 'Stores', link: '/inventory/stores', exact: false },
    { label: 'Setup', link: '/inventory/setup', exact: false },
  ];
}
