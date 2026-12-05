import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiPageHeader,
  UiSelect,
} from '../../../shared/ui';
import { AccountsNav, EXPENSE } from '../components/accounts-nav';
import { VendorDrawer, type VendorDrawerData } from '../components/vendor.drawer';
import { AccountsApi } from '../data-access/accounts.api';
import type { Vendor } from '../data-access/expenses.models';

/** `/accounts/vendors` — suppliers and what the school still owes each. */
@Component({
  selector: 'app-vendors-page',
  imports: [
    AccountsNav,
    FormsModule,
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiPageHeader,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Vendors"
      description="Suppliers on your bills. Outstanding is what approved bills still owe."
      [breadcrumbs]="[{ label: 'Accounts', link: '/accounts' }, { label: 'Vendors' }]"
    >
      <button *hasPermission="managePerm" uiButton icon="plus" (click)="edit()">New vendor</button>
    </ui-page-header>
    <app-accounts-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Vendor name"
      [search]="q()"
      (searchChange)="q.set($event); load()"
      [activeCount]="active() ? 1 : 0"
      (clear)="active.set(''); q.set(''); load()"
    >
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Active"
        [ngModel]="active()"
        (ngModelChange)="active.set($event); load()"
      >
        <option value="">All vendors</option>
        <option value="true">Active</option>
        <option value="false">Inactive</option>
      </select>
    </ui-filter-bar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load vendors" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      @if (!loading() && items().length) {
        <p class="mb-2 text-sm text-fg-muted" data-testid="vendor-total">
          Owed to vendors: {{ owed() | money }}
        </p>
      }
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="items()"
          [loading]="loading()"
          [clickable]="canManage"
          (rowClick)="edit($event)"
        >
          <ng-template uiCell="name" let-row>
            <span class="block font-medium text-fg">{{ row.name }}</span>
            @if (row.contact || row.phone) {
              <span class="text-xs text-fg-muted"
                >{{ row.contact }}{{ row.contact && row.phone ? ' · ' : '' }}{{ row.phone }}</span
              >
            }
          </ng-template>
          <ng-template uiCell="outstanding_minor" let-row>
            @if (row.outstanding_minor) {
              <button
                type="button"
                class="text-primary-600 tabular-nums hover:underline"
                (click)="$event.stopPropagation(); bills(row)"
              >
                {{ row.outstanding_minor | money }}
              </button>
            } @else {
              <span class="text-fg-muted">—</span>
            }
          </ng-template>
          <ng-template uiCell="is_active" let-row>
            <ui-badge [tone]="row.is_active ? 'success' : 'neutral'">{{
              row.is_active ? 'Active' : 'Inactive'
            }}</ui-badge>
          </ng-template>
          <ui-empty-state
            empty
            icon="users"
            [title]="q() || active() ? 'No vendors match' : 'No vendors yet'"
            description="Add the suppliers you buy from to put them on bills."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class VendorsPage {
  private readonly api = inject(AccountsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = EXPENSE;
  protected readonly canManage = inject(AuthService).canAny(EXPENSE);
  protected readonly q = signal('');
  protected readonly active = signal<'' | 'true' | 'false'>('');
  protected readonly items = signal<Vendor[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly owed = computed(() =>
    this.items().reduce((n, v) => n + v.outstanding_minor, 0),
  );
  private seq = 0;

  protected readonly columns: TableColumn<Vendor>[] = [
    { key: 'name', header: 'Vendor' },
    { key: 'tax_number', header: 'NTN', class: 'hidden md:table-cell' },
    { key: 'outstanding_minor', header: 'Outstanding', align: 'right' },
    { key: 'is_active', header: 'Status', class: 'hidden sm:table-cell' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const a = this.active();
      const rows = await firstValueFrom(
        this.api.vendors({ q: this.q().trim() || undefined, active: a ? a === 'true' : undefined }),
      );
      if (mine === this.seq) this.items.set(rows);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }

  protected bills(v: Vendor): void {
    void this.router.navigate(['/accounts/bills'], { queryParams: { vendor: v.id, unpaid: 1 } });
  }

  protected edit(vendor?: Vendor): void {
    if (vendor && !this.canManage) return;
    this.drawer
      .open<Vendor, VendorDrawerData, VendorDrawer>(
        VendorDrawer,
        {
          vendor,
          save: (input) => firstValueFrom(this.api.saveVendor(vendor?.id ?? null, input)),
        },
        '32rem',
      )
      .closed.subscribe((v) => {
        if (!v) return;
        this.toast.success(vendor ? 'Vendor updated' : 'Vendor added');
        void this.load();
      });
  }
}
