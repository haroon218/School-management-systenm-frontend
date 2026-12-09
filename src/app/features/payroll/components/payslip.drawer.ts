import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { formatDate } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { saveBlob } from '../../../shared/utils/download';
import {
  daysText,
  isOneTime,
  PAY_MODE_LABEL,
  percentLabel,
  periodLabel,
  RUN_ERRORS,
  type Payslip,
} from '../data-access/payroll.models';

export interface PayslipDrawerData {
  title: string;
  load: () => Observable<Payslip>;
  pdf: () => Observable<Blob>;
}

/** One payslip: earnings, deductions, days and how it's paid, with a PDF download. */
@Component({
  selector: 'app-payslip-drawer',
  imports: [MoneyPipe, UiBadge, UiButton, UiDrawerShell, UiEmptyState, UiIcon, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.title"
      [description]="slip() ? periodLabel(slip()!.period) + ' · ' + slip()!.branch_name : undefined"
    >
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load the payslip" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!slip()) {
        <div class="flex flex-col gap-3">
          <ui-skeleton class="h-16" /><ui-skeleton class="h-40" /><ui-skeleton class="h-24" />
        </div>
      } @else {
        @let s = slip()!;
        <dl class="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-xs text-fg-muted">Employee</dt>
            <dd class="font-medium text-fg">{{ s.employee_name }}</dd>
            <dd class="text-xs text-fg-muted">{{ s.employee_code }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Paid days</dt>
            <dd class="font-medium text-fg">{{ s.payable_days }} of {{ s.days_in_month }}</dd>
          </div>
          <div>
            <dt class="text-xs text-fg-muted">Payment</dt>
            <dd class="font-medium text-fg">{{ mode[s.pay_mode] }}</dd>
            @if (s.bank_name) {
              <dd class="text-xs text-fg-muted">{{ s.bank_name }} · {{ s.account_number }}</dd>
            }
          </div>
          @if (s.unpaid_leave_days || s.absent_days) {
            <div class="col-span-2 sm:col-span-3 flex flex-wrap gap-2">
              @if (s.unpaid_leave_days) {
                <ui-badge tone="warning">Unpaid leave {{ daysText(s.unpaid_leave_days) }}</ui-badge>
              }
              @if (s.absent_days) {
                <ui-badge tone="warning">Absent {{ daysText(s.absent_days) }}</ui-badge>
              }
            </div>
          }
        </dl>

        <div class="grid gap-4 sm:grid-cols-2">
          <section aria-label="Earnings" class="rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">Earnings</h3>
            <ul class="divide-y divide-border text-sm">
              @for (l of earnings(); track $index) {
                <li class="flex justify-between gap-3 px-3 py-1.5">
                  <span class="text-fg"
                    >{{ l.name }}
                    @if (l.rate_bp != null) {
                      <span class="text-xs text-fg-muted">{{ percentLabel(l.rate_bp) }}</span>
                    }
                    @if (oneTime(l)) {
                      <span class="text-xs text-fg-muted">one-time</span>
                    }
                  </span>
                  <span class="tabular-nums">{{ l.amount_minor | money }}</span>
                </li>
              }
            </ul>
            <p
              class="flex justify-between border-t border-border bg-surface-2 px-3 py-2 text-sm font-medium"
            >
              <span>Gross</span><span class="tabular-nums">{{ s.gross_minor | money }}</span>
            </p>
          </section>
          <section aria-label="Deductions" class="rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">Deductions</h3>
            <ul class="divide-y divide-border text-sm">
              @for (l of deductions(); track $index) {
                <li class="flex justify-between gap-3 px-3 py-1.5">
                  <span class="text-fg"
                    >{{ l.name }}
                    @if (oneTime(l)) {
                      <span class="text-xs text-fg-muted">one-time</span>
                    }
                  </span>
                  <span class="tabular-nums text-danger">−{{ l.amount_minor | money }}</span>
                </li>
              } @empty {
                <li class="px-3 py-1.5 text-fg-muted">None</li>
              }
            </ul>
            <p
              class="flex justify-between border-t border-border bg-surface-2 px-3 py-2 text-sm font-medium"
            >
              <span>Total</span><span class="tabular-nums">{{ s.deductions_minor | money }}</span>
            </p>
          </section>
        </div>
        <p
          class="mt-4 flex items-center justify-between rounded-md border-2 border-fg px-4 py-3 text-base"
          data-testid="net-pay"
        >
          <span class="font-medium">Net pay</span>
          <span class="text-lg font-semibold tabular-nums">{{ s.net_minor | money }}</span>
        </p>
        @if (s.arrears?.length) {
          <section aria-label="Arrears" class="mt-4 rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">
              Arrears for earlier months
            </h3>
            <ul class="divide-y divide-border text-sm">
              @for (a of s.arrears; track a.period) {
                <li class="flex justify-between gap-3 px-3 py-1.5">
                  <span class="text-fg">{{ periodLabel(a.period) }}</span>
                  <span class="tabular-nums" [class.text-danger]="a.amount_minor < 0">
                    {{ a.amount_minor < 0 ? '−' : '+' }}{{ abs(a.amount_minor) | money }}
                  </span>
                </li>
              }
            </ul>
            <p class="border-t border-border px-3 py-2 text-xs text-fg-muted">
              A salary change was dated back into months already paid; the difference is settled
              here.
            </p>
          </section>
        }
        @if (s.contributions?.length) {
          <section aria-label="Schemes" class="mt-4 rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">Schemes</h3>
            <table class="w-full text-sm">
              <thead class="text-xs text-fg-muted">
                <tr>
                  <th class="px-3 py-1.5 text-left font-medium">Scheme</th>
                  <th class="px-3 py-1.5 text-right font-medium">Your share</th>
                  <th class="px-3 py-1.5 text-right font-medium">School's share</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (c of s.contributions; track c.scheme_id) {
                  <tr>
                    <td class="px-3 py-1.5 text-fg">{{ c.name }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">
                      {{ c.employee_minor | money }}
                    </td>
                    <td class="px-3 py-1.5 text-right tabular-nums">
                      {{ c.employer_minor | money }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="border-t border-border px-3 py-2 text-xs text-fg-muted">
              Your share is already in deductions. The school's share is paid on top of your salary.
            </p>
          </section>
        }
        @if (s.paid_on) {
          <p class="mt-2 flex items-center gap-1 text-xs text-fg-muted">
            <ui-icon name="circle-check" [size]="14" /> Paid on {{ date(s.paid_on) }}
          </p>
        }
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        <button
          uiButton
          variant="outline"
          icon="download"
          type="button"
          [disabled]="!slip()"
          [loading]="downloading()"
          (click)="download()"
        >
          Download PDF
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class PayslipDrawer {
  protected readonly data = inject<PayslipDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly toast = inject(ToastService);
  protected readonly mode = PAY_MODE_LABEL;
  protected readonly percentLabel = percentLabel;
  protected readonly periodLabel = periodLabel;
  protected readonly abs = Math.abs;
  protected readonly daysText = daysText;
  protected readonly slip = signal<Payslip | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  protected readonly oneTime = isOneTime;
  protected readonly earnings = computed(() =>
    (this.slip()?.lines ?? []).filter((l) => l.kind === 'earning'),
  );
  protected readonly deductions = computed(() =>
    (this.slip()?.lines ?? []).filter((l) => l.kind === 'deduction'),
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.slip.set(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected async download(): Promise<void> {
    const s = this.slip();
    if (!s) return;
    this.downloading.set(true);
    try {
      saveBlob(await firstValueFrom(this.data.pdf()), `payslip-${s.employee_code}-${s.period}.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t download the PDF', RUN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
