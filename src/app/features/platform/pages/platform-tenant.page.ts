import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { PlanDialog, type PlanDialogData } from '../components/plan.dialog';
import { StatusDialog, type StatusDialogData } from '../components/status.dialog';
import {
  MOVE_LABEL,
  STATUS_META,
  ago,
  daysUntil,
  dormant,
  type PlatformTenantDetail,
  type TenantStatus,
} from '../data-access/platform.models';
import { PlatformTenantStore } from '../data-access/platform.stores';

/** `/platform/tenants/:id` — one school: usage, subscription, lifecycle history and the moves to make. */
@Component({
  selector: 'app-platform-tenant-page',
  imports: [
    DatePipe,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiSkeleton,
    UiStatCard,
  ],
  providers: [PlatformTenantStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-tenant.page.html',
})
export class PlatformTenantPage {
  /** Route param (component input binding). */
  readonly id = input.required<string>();
  protected readonly store = inject(PlatformTenantStore);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly meta = STATUS_META;
  protected readonly moves = MOVE_LABEL;
  protected readonly ago = ago;
  protected readonly dormant = dormant;
  private readonly num = new Intl.NumberFormat();

  protected readonly canManage = computed(() => this.auth.can('platform.tenant.manage'));
  protected readonly canPlan = computed(() => this.auth.can('platform.plan.manage'));

  constructor() {
    effect(() => void this.store.load(this.id()));
  }

  /** The move shown as the main button: the friendliest next step for this status. */
  protected readonly primaryMove = computed<TenantStatus | null>(() => {
    const t = this.store.tenant();
    if (!t) return null;
    const pick = (['active', 'past_due', 'suspended', 'cancelled'] as TenantStatus[]).find((s) =>
      t.next_statuses.includes(s),
    );
    return pick ?? null;
  });

  protected readonly trialLeft = computed(() => {
    const t = this.store.tenant();
    return t?.status === 'trial' && t.trial_ends_at ? daysUntil(t.trial_ends_at) : null;
  });

  /** Days the school has been on the platform. */
  protected readonly tenure = computed(() => {
    const t = this.store.tenant();
    return t ? Math.max(0, -daysUntil(t.created_at)) : 0;
  });

  protected async changeStatus(to?: TenantStatus): Promise<void> {
    const tenant = this.store.tenant();
    if (!tenant) return;
    const ref = this.dialogs.open<PlatformTenantDetail, StatusDialogData, StatusDialog>(
      StatusDialog,
      { tenant, to },
    );
    const updated = await firstValueFrom(ref.closed);
    if (!updated) return;
    this.store.set(updated);
    this.toast.success(
      `${updated.name} is now ${STATUS_META[updated.status].label.toLowerCase()}.`,
    );
  }

  protected async changePlan(): Promise<void> {
    const tenant = this.store.tenant();
    if (!tenant) return;
    const ref = this.dialogs.open<PlatformTenantDetail, PlanDialogData, PlanDialog>(PlanDialog, {
      tenant,
      plans: this.store.plans(),
    });
    const updated = await firstValueFrom(ref.closed);
    if (!updated) return;
    this.store.set(updated);
    this.toast.success(
      `${updated.name} is on ${updated.plan.name}, billed ${updated.billing_cycle}.`,
    );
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
