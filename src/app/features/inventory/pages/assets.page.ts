import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AssetDrawer, type AssetFormData } from '../components/asset.drawer';
import { InventoryNav } from '../components/inventory-nav';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ASSET_STATUS,
  assetTone,
  ivError,
  type Asset,
  type AssetStatus,
  type RoomOption,
} from '../data-access/inventory.models';

/** `/inventory/assets` — the fixed asset register, where each asset is and what it is worth now. */
@Component({
  selector: 'app-assets-page',
  imports: [
    DatePipe,
    FormsModule,
    InventoryNav,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Inventory" description="What the school keeps in its stores.">
      <button uiButton variant="outline" (click)="depreciate()">Post depreciation</button>
      <button uiButton icon="plus" (click)="create()">Register asset</button>
    </ui-page-header>
    <app-inventory-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        uiInput
        class="min-w-48 flex-1"
        type="search"
        aria-label="Search assets"
        placeholder="Tag, name or serial number"
        [ngModel]="q()"
        (ngModelChange)="typed($event)"
      />
      <label class="sr-only" for="as-f-cat">Category</label>
      <select
        uiSelect
        id="as-f-cat"
        class="w-44"
        [ngModel]="category()"
        (ngModelChange)="category.set($event)"
      >
        <option value="">All categories</option>
        @for (c of categories(); track c) {
          <option [value]="c">{{ c }}</option>
        }
      </select>
      <label class="sr-only" for="as-f-status">Status</label>
      <select
        uiSelect
        id="as-f-status"
        class="w-40"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="active">Not disposed</option>
        <option value="">All</option>
        @for (s of statuses; track s[0]) {
          <option [value]="s[0]">{{ s[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load assets" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (assets() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!assets()!.length) {
      <ui-card>
        <ui-empty-state
          icon="archive"
          title="No assets"
          [description]="
            filtered()
              ? 'Nothing matches your filters.'
              : 'Register furniture, computers and equipment to track where they are and what they are worth.'
          "
        />
      </ui-card>
    } @else {
      <div class="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
        <span>{{ assets()!.length }} assets</span>
        <span>Cost {{ totals().cost | money }}</span>
        <span data-testid="as-book-total">Book value {{ totals().book | money }}</span>
      </div>
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Asset</th>
                <th class="px-4 py-2 font-medium">Category</th>
                <th class="px-4 py-2 font-medium">Where</th>
                <th class="px-4 py-2 font-medium">Status</th>
                <th class="px-4 py-2 text-right font-medium">Cost</th>
                <th class="px-4 py-2 text-right font-medium">Book value</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (a of assets(); track a.id) {
                <tr [attr.data-testid]="'asset-' + a.asset_tag">
                  <td class="px-4 py-2.5">
                    <a
                      class="font-medium text-fg hover:underline"
                      [routerLink]="['/inventory/assets', a.id]"
                      >{{ a.name }}</a
                    >
                    <div class="text-xs text-fg-muted">
                      {{ a.asset_tag }} · bought {{ a.purchase_date | date: 'd MMM y' }}
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-fg-muted">{{ a.category }}</td>
                  <td class="px-4 py-2.5">
                    {{ a.room_name || '—' }}
                    @if (a.employee_name) {
                      <div class="text-xs text-fg-muted">with {{ a.employee_name }}</div>
                    }
                  </td>
                  <td class="px-4 py-2.5">
                    <ui-badge [tone]="tone(a.status)">{{ label(a.status) }}</ui-badge>
                  </td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ a.cost_minor | money }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">
                    {{ a.book_value_minor | money }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class AssetsPage implements OnDestroy {
  private readonly api = inject(InventoryApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly money = new MoneyPipe();
  protected readonly statuses = Object.entries(ASSET_STATUS) as [AssetStatus, string][];
  protected readonly label = (s: AssetStatus) => ASSET_STATUS[s];
  protected readonly tone = assetTone;
  protected readonly q = signal('');
  protected readonly category = signal('');
  protected readonly status = signal('active');
  protected readonly categories = signal<string[]>([]);
  protected readonly assets = signal<Asset[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filtered = computed(
    () => !!this.q() || !!this.category() || this.status() !== 'active',
  );
  protected readonly totals = computed(() =>
    (this.assets() ?? []).reduce(
      (t, a) => ({ cost: t.cost + a.cost_minor, book: t.book + a.book_value_minor }),
      { cost: 0, book: 0 },
    ),
  );
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    effect(() => {
      this.q();
      this.category();
      this.status();
      untracked(() => void this.load());
    });
    void this.loadCategories();
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  private async loadCategories(): Promise<void> {
    try {
      this.categories.set(await firstValueFrom(this.api.assetCategories()));
    } catch {
      this.categories.set([]);
    }
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.assets.set(null);
    try {
      const list = await firstValueFrom(
        this.api.assets({
          q: this.q() || undefined,
          category: this.category() || undefined,
          status: this.status() || undefined,
        }),
      );
      if (mine === this.seq) this.assets.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(ivError(e));
    }
  }

  protected async create(): Promise<void> {
    try {
      const [rooms, vendors] = await Promise.all([
        firstValueFrom(this.api.rooms()).catch(() => [] as RoomOption[]),
        firstValueFrom(this.api.vendors()).catch(() => []),
      ]);
      this.drawer
        .open<Asset, AssetFormData>(AssetDrawer, {
          branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
          branchId: this.ctx.branchId(),
          rooms,
          vendors,
          categories: this.categories(),
          save: (input) => firstValueFrom(this.api.saveAsset(null, input)),
        })
        .closed.subscribe((a) => {
          if (!a) return;
          this.toast.success(`${a.asset_tag} registered`);
          void this.router.navigate(['/inventory/assets', a.id]);
        });
    } catch (e) {
      this.toast.error('Couldn’t open the form', ivError(e));
    }
  }

  /** Posts every month still due up to last month (or this month, if chosen). */
  protected async depreciate(): Promise<void> {
    const t = todayIso();
    const d = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 2, 1));
    const month = d.toISOString().slice(0, 7);
    const monthName = d.toLocaleDateString('en', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const ok = await this.dialog.confirm({
      title: 'Post depreciation?',
      message: `Charges every month still due up to ${monthName} and posts it to the ledger (Dr Depreciation, Cr Accumulated depreciation). Months already posted are skipped.`,
      confirmText: 'Post',
    });
    if (!ok) return;
    try {
      const run = await firstValueFrom(this.api.runDepreciation(month));
      if (run.months)
        this.toast.success(
          'Depreciation posted',
          `${this.money.transform(run.amount_minor)} over ${run.months} asset-months.`,
        );
      else
        this.toast.success('Nothing to post', `Depreciation is up to date through ${monthName}.`);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t post depreciation', ivError(e));
    }
  }
}
