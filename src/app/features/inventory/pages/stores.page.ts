import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { InventoryNav } from '../components/inventory-nav';
import { StoreDrawer, type StoreFormData } from '../components/store.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import { ivError, type Store } from '../data-access/inventory.models';
import { MANAGE } from '../data-access/inventory.perms';

/** `/inventory/stores` — the store rooms, who keeps them and what they hold. */
@Component({
  selector: 'app-stores-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    InventoryNav,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Inventory" description="What the school keeps in its stores.">
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="edit(null)">
        New store
      </button>
    </ui-page-header>
    <app-inventory-nav />

    <label class="mb-4 flex items-center gap-2 text-sm text-fg-muted">
      <input
        type="checkbox"
        uiCheckbox
        [ngModel]="archived()"
        (ngModelChange)="archived.set($event); load()"
      />
      Show archived
    </label>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load stores" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (stores() === null) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else if (!stores()!.length) {
      <ui-card>
        <ui-empty-state
          icon="archive"
          title="No stores"
          description="Add the rooms where stock is kept, like the main store or the science lab."
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (s of stores(); track s.id) {
          <ui-card [attr.data-testid]="'store-' + s.name">
            <div class="flex items-start gap-2">
              <div class="flex-1">
                <h2 class="font-semibold text-fg">{{ s.name }}</h2>
                <p class="text-xs text-fg-muted">
                  {{ s.branch_name }}
                  @if (s.location) {
                    · {{ s.location }}
                  }
                </p>
              </div>
              @if (!s.active) {
                <ui-badge>Archived</ui-badge>
              }
            </div>
            <dl class="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt class="text-xs text-fg-muted">Items held</dt>
                <dd class="font-medium text-fg">{{ s.items }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Value</dt>
                <dd class="font-medium text-fg tabular-nums">{{ s.value_minor | money }}</dd>
              </div>
              <div class="col-span-2">
                <dt class="text-xs text-fg-muted">Keeper</dt>
                <dd class="text-fg">{{ s.keeper_name || 'Not set' }}</dd>
              </div>
            </dl>
            <div class="mt-3 flex gap-2" *hasPermission="managePerm">
              <button
                uiButton
                size="sm"
                variant="outline"
                [attr.aria-label]="'Edit ' + s.name"
                (click)="edit(s)"
              >
                Edit
              </button>
              <button
                uiButton
                size="sm"
                variant="ghost"
                [attr.aria-label]="'Delete ' + s.name"
                (click)="remove(s)"
              >
                Delete
              </button>
            </div>
          </ui-card>
        }
      </div>
    }
  `,
})
export class StoresPage implements OnInit {
  private readonly api = inject(InventoryApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly archived = signal(false);
  protected readonly stores = signal<Store[] | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.stores.set(null);
    try {
      this.stores.set(await firstValueFrom(this.api.stores(this.archived())));
    } catch (e) {
      this.error.set(ivError(e));
    }
  }

  protected edit(s: Store | null): void {
    this.drawer
      .open<Store, StoreFormData>(StoreDrawer, {
        store: s ?? undefined,
        branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
        branchId: this.ctx.branchId(),
        save: (input) => firstValueFrom(this.api.saveStore(s?.id ?? null, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Store saved', saved.name);
        void this.load();
      });
  }

  protected async remove(s: Store): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${s.name}?`,
      message: 'Only a store with no stock history can be deleted; otherwise archive it.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeStore(s.id));
      this.toast.success('Store deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', ivError(e));
    }
  }
}
