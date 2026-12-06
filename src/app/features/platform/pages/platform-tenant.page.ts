import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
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
  UiSwitch,
} from '../../../shared/ui';
import { ImpersonateDialog, type ImpersonateDialogData } from '../components/impersonate.dialog';
import { PlanDialog, type PlanDialogData } from '../components/plan.dialog';
import { StatusDialog, type StatusDialogData } from '../components/status.dialog';
import {
  MOVE_LABEL,
  STATUS_META,
  ago,
  daysUntil,
  dormant,
  moduleNote,
  sessionState,
  type ModuleState,
  type PlatformTenantDetail,
  type TenantStatus,
} from '../data-access/platform.models';
import { PlatformApi, errorText } from '../data-access/platform.api';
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
    UiSwitch,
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
  private readonly api = inject(PlatformApi);
  protected readonly meta = STATUS_META;
  protected readonly moduleNote = moduleNote;
  protected readonly sessionState = sessionState;
  /** Module code being switched. */
  protected readonly switching = signal<string | null>(null);

  /** Enabled modules out of all, and how many differ from the plan. */
  protected readonly moduleStats = computed(() => {
    const ms = this.store.tenant()?.modules ?? [];
    return {
      on: ms.filter((m) => m.enabled).length,
      total: ms.length,
      overridden: ms.filter((m) => m.override).length,
    };
  });
  protected readonly moves = MOVE_LABEL;
  protected readonly ago = ago;
  protected readonly dormant = dormant;
  private readonly num = new Intl.NumberFormat();

  protected readonly canManage = computed(() => this.auth.can('platform.tenant.manage'));
  protected readonly canPlan = computed(() => this.auth.can('platform.plan.manage'));
  protected readonly canImpersonate = computed(() => this.auth.can('platform.impersonate'));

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

  /** "View as" a staff member in a new, read-only tab (5.10). */
  protected async viewAs(): Promise<void> {
    const tenant = this.store.tenant();
    if (!tenant) return;
    const ref = this.dialogs.open<boolean, ImpersonateDialogData, ImpersonateDialog>(
      ImpersonateDialog,
      { tenant },
    );
    if (await firstValueFrom(ref.closed)) {
      this.store.set(await this.api.tenant(tenant.id));
    }
  }

  /** Switches a module; landing back on the plan's default clears the override. */
  protected async setModule(m: ModuleState, enabled: boolean): Promise<void> {
    const t = this.store.tenant();
    if (!t || m.core || this.switching()) return;
    this.switching.set(m.code);
    try {
      const updated = await this.api.setModule(
        t.id,
        m.code,
        enabled === m.in_plan ? null : enabled,
      );
      this.store.set(updated);
      this.toast.success(`${m.name} ${enabled ? 'switched on' : 'switched off'} for ${t.name}.`);
    } catch (e) {
      this.store.set(structuredClone(t)); // put the switch back
      this.toast.error(errorText(e, `Could not switch ${m.name}`));
    } finally {
      this.switching.set(null);
    }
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
