import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFilterBar,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
  type TabItem,
} from '../../../shared/ui';
import {
  STATUS_META,
  TENANT_STATUSES,
  ago,
  dormant,
  type PlatformTenant,
  type TenantStatus,
} from '../data-access/platform.models';
import { PlatformTenantsStore } from '../data-access/platform.stores';

/** `/platform/tenants` — every school, with status tabs, search and plan filter. Filters live in the URL. */
@Component({
  selector: 'app-platform-tenants-page',
  imports: [
    DatePipe,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFilterBar,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  providers: [PlatformTenantsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-tenants.page.html',
})
export class PlatformTenantsPage {
  protected readonly store = inject(PlatformTenantsStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly meta = STATUS_META;
  protected readonly ago = ago;
  protected readonly dormant = dormant;
  private readonly num = new Intl.NumberFormat();

  constructor() {
    // The URL is the source of truth for filters, so overview links (?status=, ?plan=) and Back work.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) =>
      this.store.setFilters({
        q: p.get('q') ?? '',
        status: (p.get('status') as TenantStatus | null) ?? '',
        plan: p.get('plan') ?? '',
      }),
    );
  }

  protected readonly tabs = computed<TabItem[]>(() => {
    const c = this.store.counts();
    return [
      { id: 'all', label: 'All', count: c['all'] ?? 0 },
      ...TENANT_STATUSES.map((s) => ({ id: s, label: STATUS_META[s].label, count: c[s] ?? 0 })),
    ];
  });

  protected readonly activeTab = computed(() => this.store.filters().status || 'all');

  protected setQuery(patch: Record<string, string | null>): void {
    const merged = { ...this.route.snapshot.queryParams, ...patch };
    for (const k of Object.keys(merged)) if (!merged[k]) delete merged[k];
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: merged,
      replaceUrl: true,
    });
  }

  protected tab(id: string): void {
    this.setQuery({ status: id === 'all' ? null : id });
  }

  protected clear(): void {
    this.setQuery({ q: null, plan: null });
  }

  protected open(t: PlatformTenant): void {
    void this.router.navigate(['/platform/tenants', t.id]);
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }

  protected count(n: number): string {
    return this.num.format(n);
  }
}
