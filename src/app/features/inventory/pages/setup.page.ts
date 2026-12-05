import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { InventoryNav } from '../components/inventory-nav';
import { MasterDrawer, type MasterData } from '../components/master.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import { ivError, type Category, type Unit } from '../data-access/inventory.models';
import { MANAGE } from '../data-access/inventory.perms';

/** `/inventory/setup` — item categories and units of measure. */
@Component({
  selector: 'app-inventory-setup-page',
  imports: [
    HasPermissionDirective,
    InventoryNav,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Inventory" description="What the school keeps in its stores." />
    <app-inventory-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the setup" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card flush>
          <div class="flex items-center gap-2 border-b border-border px-4 py-3">
            <h2 class="flex-1 font-semibold text-fg">Categories</h2>
            <button
              uiButton
              size="sm"
              icon="plus"
              *hasPermission="managePerm"
              (click)="category(null)"
            >
              Add category
            </button>
          </div>
          @if (categories() === null) {
            <div class="p-4"><ui-skeleton class="h-20" /></div>
          } @else if (!categories()!.length) {
            <ui-empty-state
              icon="archive"
              title="No categories"
              description="Group items, like Stationery or Cleaning."
            />
          } @else {
            <ul class="divide-y divide-border">
              @for (c of categories(); track c.id) {
                <li
                  class="flex items-center gap-3 px-4 py-2.5 text-sm"
                  [attr.data-testid]="'category-' + c.name"
                >
                  <span class="flex-1 font-medium text-fg">{{ c.name }}</span>
                  @if (!c.active) {
                    <ui-badge>Archived</ui-badge>
                  }
                  <span class="text-fg-muted"
                    >{{ c.items }} {{ c.items === 1 ? 'item' : 'items' }}</span
                  >
                  <ng-container *hasPermission="managePerm">
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      [attr.aria-label]="'Edit ' + c.name"
                      (click)="category(c)"
                    >
                      Edit
                    </button>
                    @if (!c.items) {
                      <button
                        uiButton
                        size="sm"
                        variant="ghost"
                        [attr.aria-label]="'Delete ' + c.name"
                        (click)="removeCategory(c)"
                      >
                        Delete
                      </button>
                    }
                  </ng-container>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card flush>
          <div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <h2 class="flex-1 font-semibold text-fg">Units</h2>
            <ng-container *hasPermission="managePerm">
              <button
                uiButton
                size="sm"
                variant="outline"
                [loading]="adding()"
                (click)="defaults()"
              >
                Add usual units
              </button>
              <button uiButton size="sm" icon="plus" (click)="unit(null)">Add unit</button>
            </ng-container>
          </div>
          @if (units() === null) {
            <div class="p-4"><ui-skeleton class="h-20" /></div>
          } @else if (!units()!.length) {
            <ui-empty-state
              icon="archive"
              title="No units"
              description="Items are counted in a unit, like pieces, boxes or litres."
            />
          } @else {
            <ul class="divide-y divide-border">
              @for (u of units(); track u.id) {
                <li
                  class="flex items-center gap-3 px-4 py-2.5 text-sm"
                  [attr.data-testid]="'unit-' + u.name"
                >
                  <span class="flex-1 font-medium text-fg">
                    {{ u.name }} <span class="text-fg-muted">({{ u.symbol }})</span>
                  </span>
                  @if (u.decimals) {
                    <ui-badge tone="info">Decimals</ui-badge>
                  }
                  <span class="text-fg-muted"
                    >{{ u.items }} {{ u.items === 1 ? 'item' : 'items' }}</span
                  >
                  <ng-container *hasPermission="managePerm">
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      [attr.aria-label]="'Edit ' + u.name"
                      (click)="unit(u)"
                    >
                      Edit
                    </button>
                    @if (!u.items) {
                      <button
                        uiButton
                        size="sm"
                        variant="ghost"
                        [attr.aria-label]="'Delete ' + u.name"
                        (click)="removeUnit(u)"
                      >
                        Delete
                      </button>
                    }
                  </ng-container>
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class SetupPage implements OnInit {
  private readonly api = inject(InventoryApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly categories = signal<Category[] | null>(null);
  protected readonly units = signal<Unit[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly adding = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [c, u] = await Promise.all([
        firstValueFrom(this.api.categories(true)),
        firstValueFrom(this.api.units()),
      ]);
      this.categories.set(c);
      this.units.set(u);
    } catch (e) {
      this.error.set(ivError(e));
    }
  }

  protected category(c: Category | null): void {
    this.drawer
      .open<Category | Unit, MasterData>(MasterDrawer, {
        kind: 'category',
        category: c ?? undefined,
        save: (name, active) => firstValueFrom(this.api.saveCategory(c?.id ?? null, name, active)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Category saved');
        void this.load();
      });
  }

  protected unit(u: Unit | null): void {
    this.drawer
      .open<Category | Unit, MasterData>(MasterDrawer, {
        kind: 'unit',
        unit: u ?? undefined,
        save: (input) => firstValueFrom(this.api.saveUnit(u?.id ?? null, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Unit saved');
        void this.load();
      });
  }

  protected async defaults(): Promise<void> {
    this.adding.set(true);
    try {
      this.units.set(await firstValueFrom(this.api.defaultUnits()));
      this.toast.success('Usual units added');
    } catch (e) {
      this.toast.error('Couldn’t add them', ivError(e));
    } finally {
      this.adding.set(false);
    }
  }

  private async confirmDelete(name: string): Promise<boolean> {
    return this.dialog.confirm({
      title: `Delete ${name}?`,
      message: 'Nothing uses it, so it can be removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
  }

  protected async removeCategory(c: Category): Promise<void> {
    if (!(await this.confirmDelete(c.name))) return;
    try {
      await firstValueFrom(this.api.removeCategory(c.id));
      this.toast.success('Category deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', ivError(e));
    }
  }

  protected async removeUnit(u: Unit): Promise<void> {
    if (!(await this.confirmDelete(u.name))) return;
    try {
      await firstValueFrom(this.api.removeUnit(u.id));
      this.toast.success('Unit deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', ivError(e));
    }
  }
}
