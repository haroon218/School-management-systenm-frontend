import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge, UiButton, UiDialogShell, UiIcon } from '../../../shared/ui';
import { PlatformApi, errorText } from '../data-access/platform.api';
import {
  monthlyMinor,
  paying,
  type BillingCycle,
  type Plan,
  type PlatformTenantDetail,
} from '../data-access/platform.models';

export interface PlanDialogData {
  tenant: PlatformTenantDetail;
  plans: Plan[];
}

/** Put a school on another plan or billing cycle. Closes with the updated school, or undefined. */
@Component({
  selector: 'app-plan-dialog',
  imports: [MoneyPipe, UiBadge, UiButton, UiDialogShell, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 36rem' },
  template: `
    <ui-dialog-shell title="Change plan" [description]="data.tenant.name">
      <div
        class="mb-4 inline-flex rounded-lg border border-border bg-surface-2 p-1"
        role="radiogroup"
        aria-label="Billing cycle"
      >
        @for (c of cycles; track c.id) {
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="cycle() === c.id"
            class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
            [class]="
              cycle() === c.id ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
            "
            (click)="cycle.set(c.id)"
          >
            {{ c.label }}
          </button>
        }
      </div>

      <div class="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Plan">
        @for (p of data.plans; track p.code) {
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="code() === p.code"
            class="relative flex flex-col items-start rounded-xl border px-4 py-3 text-left transition-colors"
            [class]="
              code() === p.code
                ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-500 dark:bg-primary-900/30'
                : 'border-border hover:bg-surface-2'
            "
            (click)="code.set(p.code)"
          >
            <span class="flex w-full items-center justify-between gap-2">
              <span class="text-sm font-semibold text-fg">{{ p.name }}</span>
              @if (p.code === data.tenant.plan.code) {
                <ui-badge tone="neutral">Current</ui-badge>
              } @else if (!p.is_public) {
                <ui-badge tone="info">Private</ui-badge>
              }
            </span>
            <span class="mt-1 text-lg font-semibold tracking-tight text-fg tabular-nums">
              @if (price(p)) {
                {{ price(p) | money: { currency: p.currency } }}
                <span class="text-xs font-normal text-fg-muted"
                  >/ {{ cycle() === 'yearly' ? 'year' : 'month' }}</span
                >
              } @else {
                Free
              }
            </span>
            @if (cycle() === 'yearly' && p.price_monthly_minor) {
              <span class="text-xs text-success">
                Saves
                {{
                  p.price_monthly_minor * 12 - p.price_yearly_minor
                    | money: { currency: p.currency }
                }}
                a year
              </span>
            }
          </button>
        }
      </div>

      <div class="mt-4 flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
        <ui-icon name="trending-up" [size]="16" class="text-fg-muted" />
        <span class="text-fg-muted">
          @if (!paidStatus) {
            MRR stays at zero until the school is active.
          } @else {
            MRR {{ data.tenant.mrr.amount_minor | money: { currency: data.tenant.mrr.currency } }} →
            <span class="font-semibold text-fg">{{
              newMrr().amount | money: { currency: newMrr().currency }
            }}</span>
          }
        </span>
      </div>

      @if (error()) {
        <p class="mt-3 flex items-center gap-2 text-sm text-danger" role="alert">
          <ui-icon name="circle-alert" [size]="16" /> {{ error() }}
        </p>
      }

      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          icon="check"
          [disabled]="unchanged()"
          [loading]="saving()"
          (click)="save()"
        >
          Save plan
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class PlanDialog {
  protected readonly data = inject<PlanDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PlatformTenantDetail>>(DialogRef);
  private readonly api = inject(PlatformApi);
  protected readonly cycles: { id: BillingCycle; label: string }[] = [
    { id: 'monthly', label: 'Monthly' },
    { id: 'yearly', label: 'Yearly' },
  ];
  protected readonly code = signal(this.data.tenant.plan.code);
  protected readonly cycle = signal<BillingCycle>(this.data.tenant.billing_cycle);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly paidStatus = paying(this.data.tenant.status);

  protected readonly unchanged = computed(
    () =>
      this.code() === this.data.tenant.plan.code && this.cycle() === this.data.tenant.billing_cycle,
  );
  protected readonly newMrr = computed(() => {
    const p = this.data.plans.find((x) => x.code === this.code());
    return {
      amount: p ? monthlyMinor(this.cycle(), p.price_monthly_minor, p.price_yearly_minor) : 0,
      currency: p?.currency ?? 'USD',
    };
  });

  protected price(p: Plan): number {
    return this.cycle() === 'yearly' ? p.price_yearly_minor : p.price_monthly_minor;
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.api.changePlan(this.data.tenant.id, this.code(), this.cycle()));
    } catch (e) {
      this.error.set(errorText(e, 'Could not change the plan'));
    } finally {
      this.saving.set(false);
    }
  }
}
