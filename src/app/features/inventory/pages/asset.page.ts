import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AssetMoveDrawer, type AssetMoveData } from '../components/asset-move.drawer';
import { AssetDrawer, type AssetFormData } from '../components/asset.drawer';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ASSET_STATUS,
  assetTone,
  ivError,
  type Asset,
  type AssetStatus,
  type RoomOption,
} from '../data-access/inventory.models';

/** `/inventory/assets/:id` — an asset's details, where it has been and its depreciation schedule. */
@Component({
  selector: 'app-asset-page',
  imports: [
    DatePipe,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Asset" />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the asset" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (asset(); as a) {
      <ui-page-header
        [title]="a.asset_tag + ' · ' + a.name"
        [description]="
          a.category + (a.serial_no ? ' · S/N ' + a.serial_no : '') + ' · ' + a.branch_name
        "
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/inventory/assets">Assets</a>
        @if (a.status !== 'disposed') {
          <button uiButton (click)="act(a, 'move')">Move</button>
          <button uiButton variant="outline" icon="pencil" (click)="edit(a)">Edit</button>
          <button uiButton variant="ghost" (click)="act(a, 'dispose')">Dispose</button>
        }
      </ui-page-header>

      <div class="mb-4 grid gap-4 md:grid-cols-4">
        <ui-card>
          <div class="text-xs text-fg-muted">Status</div>
          <div class="mt-1">
            <ui-badge [tone]="tone(a.status)" data-testid="asset-status">{{
              label(a.status)
            }}</ui-badge>
          </div>
          <div class="mt-2 text-sm text-fg" data-testid="asset-where">
            {{ a.room_name || 'No room' }}{{ a.employee_name ? ' · with ' + a.employee_name : '' }}
          </div>
        </ui-card>
        <ui-card>
          <div class="text-xs text-fg-muted">Cost</div>
          <div class="mt-1 text-lg font-semibold tabular-nums">{{ a.cost_minor | money }}</div>
          <div class="text-xs text-fg-muted">
            Bought {{ a.purchase_date | date: 'd MMM y'
            }}{{ a.vendor_name ? ' from ' + a.vendor_name : '' }}
          </div>
        </ui-card>
        <ui-card>
          <div class="text-xs text-fg-muted">Depreciated</div>
          <div class="mt-1 text-lg font-semibold tabular-nums">
            {{ a.depreciated_minor | money }}
          </div>
          <div class="text-xs text-fg-muted">
            @if (a.depreciation_method === 'none') {
              Not depreciated
            } @else {
              {{ a.monthly_minor | money }}/month over {{ a.useful_life_months }} months
            }
          </div>
        </ui-card>
        <ui-card>
          <div class="text-xs text-fg-muted">Book value</div>
          <div class="mt-1 text-lg font-semibold tabular-nums" data-testid="asset-book">
            {{ a.book_value_minor | money }}
          </div>
          <div class="text-xs text-fg-muted">
            @if (a.depreciated_through) {
              Posted through {{ a.depreciated_through | date: 'MMM y' }}
            } @else {
              Nothing posted yet
            }
          </div>
        </ui-card>
      </div>

      @if (a.status === 'disposed') {
        <ui-card class="mb-4 block">
          <p class="text-sm">
            Disposed of on {{ a.disposed_on | date: 'd MMM y' }}
            @if (a.disposal_value_minor !== null) {
              for {{ a.disposal_value_minor | money }}
            }
            {{ a.disposal_note ? '· ' + a.disposal_note : '' }}
          </p>
        </ui-card>
      }
      @if (a.notes) {
        <p class="mb-4 text-sm text-fg-muted">{{ a.notes }}</p>
      }

      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card flush>
          <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">History</h2>
          <ul class="divide-y divide-border">
            @for (m of a.moves ?? []; track m.id) {
              <li class="px-4 py-2.5 text-sm">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="w-24 text-fg-muted">{{ m.moved_on | date: 'd MMM y' }}</span>
                  <ui-badge [tone]="tone(m.status)">{{ label(m.status) }}</ui-badge>
                  <span>{{ m.room_name }}{{ m.employee_name ? ' · ' + m.employee_name : '' }}</span>
                </div>
                @if (m.note) {
                  <div class="mt-0.5 pl-26 text-xs text-fg-muted">{{ m.note }}</div>
                }
              </li>
            }
          </ul>
        </ui-card>

        <ui-card flush>
          <h2 class="border-b border-border px-4 py-3 font-semibold text-fg">
            Depreciation schedule
          </h2>
          @if (!a.schedule?.length) {
            <p class="px-4 py-3 text-sm text-fg-muted">This asset isn't depreciated.</p>
          } @else {
            <div class="max-h-96 overflow-auto">
              <table class="w-full text-sm">
                <thead
                  class="sticky top-0 border-b border-border bg-surface text-left text-xs text-fg-muted"
                >
                  <tr>
                    <th class="px-4 py-2 font-medium">Month</th>
                    <th class="px-4 py-2 text-right font-medium">Charge</th>
                    <th class="px-4 py-2 text-right font-medium">Book value</th>
                    <th class="px-4 py-2 font-medium"><span class="sr-only">Posted</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (d of a.schedule; track d.month) {
                    <tr [class.text-fg-muted]="!d.posted">
                      <td class="px-4 py-2">{{ d.month | date: 'MMM y' }}</td>
                      <td class="px-4 py-2 text-right tabular-nums">
                        {{ d.amount_minor | money }}
                      </td>
                      <td class="px-4 py-2 text-right tabular-nums">
                        {{ d.book_value_minor | money }}
                      </td>
                      <td class="px-4 py-2 text-xs">
                        @if (d.posted) {
                          <ui-badge tone="success">Posted</ui-badge>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </ui-card>
      </div>
    } @else {
      <ui-page-header title="Asset" />
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    }
  `,
})
export class AssetPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(InventoryApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly tone = assetTone;
  protected readonly label = (s: AssetStatus) => ASSET_STATUS[s];
  protected readonly asset = signal<Asset | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.asset.set(await firstValueFrom(this.api.asset(this.id())));
    } catch (e) {
      this.error.set(ivError(e));
    }
  }

  private rooms(): Promise<RoomOption[]> {
    return firstValueFrom(this.api.rooms()).catch(() => []);
  }

  protected async edit(a: Asset): Promise<void> {
    const [vendors, categories] = await Promise.all([
      firstValueFrom(this.api.vendors()).catch(() => []),
      firstValueFrom(this.api.assetCategories()).catch(() => []),
    ]);
    this.drawer
      .open<Asset, AssetFormData>(AssetDrawer, {
        asset: a,
        branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
        branchId: a.branch_id,
        rooms: [],
        vendors,
        categories,
        save: (input) => firstValueFrom(this.api.saveAsset(a.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Asset saved');
        void this.load();
      });
  }

  protected async act(a: Asset, mode: 'move' | 'dispose'): Promise<void> {
    this.drawer
      .open<Asset, AssetMoveData>(AssetMoveDrawer, {
        asset: a,
        mode,
        rooms: await this.rooms(),
        move: (input) => firstValueFrom(this.api.moveAsset(a.id, input)),
        dispose: (input) => firstValueFrom(this.api.disposeAsset(a.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(mode === 'move' ? 'Move saved' : `${a.asset_tag} disposed of`);
        void this.load();
      });
  }
}
