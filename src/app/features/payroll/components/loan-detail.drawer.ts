import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import {
  LOAN_ERRORS,
  LOAN_KIND_LABEL,
  LOAN_STATUS,
  periodLabel,
  RUN_STATUS,
  type Loan,
} from '../data-access/payroll.models';
import { LOAN_MANAGE } from './../data-access/payroll.perms';

export interface LoanDetailData {
  load: () => Observable<Loan>;
  /** Absent in self-service. */
  cancel?: () => Observable<Loan>;
}

/** A loan's balance and the payslips that recovered it; managers can stop further recoveries. */
@Component({
  selector: 'app-loan-detail-drawer',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiEmptyState,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="loan() ? kindLabel[loan()!.kind] : 'Loan'"
      [description]="loan() ? loan()!.employee_name + ' · ' + loan()!.employee_code : undefined"
    >
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the loan" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!loan()) {
        <div class="flex flex-col gap-3">
          <ui-skeleton class="h-24" /><ui-skeleton class="h-32" />
        </div>
      } @else {
        @let l = loan()!;
        <div class="mb-4 flex items-center gap-2">
          <ui-badge [tone]="status[l.status].tone">{{ status[l.status].label }}</ui-badge>
          @if (l.reason) {
            <span class="text-sm text-fg-muted">{{ l.reason }}</span>
          }
        </div>
        <dl class="mb-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-xs text-fg-muted">Amount</dt>
            <dd class="font-medium text-fg tabular-nums">{{ l.principal_minor | money }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Instalment</dt>
            <dd class="font-medium text-fg tabular-nums">{{ l.installment_minor | money }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Recovered</dt>
            <dd class="font-medium text-fg tabular-nums">{{ l.recovered_minor | money }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Outstanding</dt>
            <dd class="font-semibold text-fg tabular-nums" data-testid="outstanding">
              {{ l.outstanding_minor | money }}
            </dd>
          </div>
        </dl>
        <div class="mb-1 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div class="h-full rounded-full bg-primary-600" [style.width.%]="progress()"></div>
        </div>
        <p class="mb-5 text-xs text-fg-muted">From {{ label(l.start_period) }} payroll</p>

        @if (l.recoveries) {
          <h3 class="mb-2 text-sm font-medium text-fg">Recoveries</h3>
          <ul class="divide-y divide-border rounded-md border border-border text-sm">
            @for (r of l.recoveries; track r.period) {
              <li class="flex items-center justify-between gap-3 px-3 py-2">
                <span class="text-fg">{{ label(r.period) }}</span>
                <span class="flex items-center gap-2">
                  @if (r.run_status === 'computed' || r.run_status === 'approved') {
                    <ui-badge [tone]="runStatus[r.run_status].tone">{{
                      runStatus[r.run_status].label
                    }}</ui-badge>
                  }
                  <span class="tabular-nums">{{ r.amount_minor | money }}</span>
                </span>
              </li>
            } @empty {
              <li class="px-3 py-2 text-fg-muted">Nothing recovered yet.</li>
            }
          </ul>
        }
        @if (l.status === 'cancelled') {
          <p class="mt-3 text-sm text-fg-muted">
            Cancelled; nothing more will be deducted. What was recovered stays on the payslips.
          </p>
        }
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close(changed)">Close</button>
        @if (data.cancel && loan()?.status === 'active') {
          <button
            *hasPermission="manage"
            uiButton
            variant="outline"
            type="button"
            [loading]="cancelling()"
            (click)="cancel()"
          >
            Cancel loan
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class LoanDetailDrawer {
  protected readonly data = inject<LoanDetailData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly manage = LOAN_MANAGE;
  protected readonly kindLabel = LOAN_KIND_LABEL;
  protected readonly status: Record<string, (typeof LOAN_STATUS)['active']> = LOAN_STATUS;
  protected readonly runStatus: Record<string, (typeof RUN_STATUS)['draft']> = RUN_STATUS;
  protected readonly label = periodLabel;
  protected readonly loan = signal<Loan | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly cancelling = signal(false);
  protected changed = false;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.loan.set(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected progress(): number {
    const l = this.loan();
    return l ? Math.round((l.recovered_minor / l.principal_minor) * 100) : 0;
  }

  protected async cancel(): Promise<void> {
    const l = this.loan();
    if (!l || !this.data.cancel) return;
    const ok = await this.dialogs.confirm({
      title: 'Cancel this loan?',
      message: `Nothing more is deducted for ${l.employee_name}. The outstanding balance is written off here; what was recovered stays on the payslips.`,
      confirmText: 'Cancel loan',
      tone: 'danger',
    });
    if (!ok) return;
    this.cancelling.set(true);
    try {
      this.loan.set(await firstValueFrom(this.data.cancel()));
      this.changed = true;
      this.toast.success('Loan cancelled');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t cancel the loan', LOAN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.cancelling.set(false);
    }
  }
}
