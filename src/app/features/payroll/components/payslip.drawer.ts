import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { formatDate, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { saveBlob } from '../../../shared/utils/download';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  daysText,
  isOneTime,
  PAY_MODE_LABEL,
  percentLabel,
  periodLabel,
  RUN_ERRORS,
  SLIP_PAY_STATE,
  slipPayState,
  slipPaymentProblem,
  type PayMode,
  type Payslip,
  type RunStatus,
  type SlipPaymentInput,
  attendanceText,
  type EmailResult,
} from '../data-access/payroll.models';

/** Hold, pay-mode and part-payment actions on a run's payslip (D109); only for payroll managers. */
export interface PayslipPayActions {
  runStatus: RunStatus;
  hold: (reason?: string) => Observable<Payslip>;
  release: () => Observable<Payslip>;
  setMode: (mode: PayMode) => Observable<Payslip>;
  pay: (input: SlipPaymentInput) => Observable<Payslip>;
  /** Emails this payslip (D110); paid or locked runs. */
  email?: () => Observable<EmailResult>;
  /** Called after any change so the run can refresh its totals. */
  changed: () => void;
}

export interface PayslipDrawerData {
  title: string;
  load: () => Observable<Payslip>;
  pdf: () => Observable<Blob>;
  actions?: PayslipPayActions;
}

const SLIP_ERRORS: Record<string, string> = {
  ...RUN_ERRORS,
  payslip_held: 'Release the payslip before paying it.',
  payslip_paid: 'This payslip is already fully paid.',
  no_bank_account: 'Add a bank account for this employee before paying by bank.',
};

/** One payslip: earnings, deductions, days and how it's paid, with a PDF download. */
@Component({
  selector: 'app-payslip-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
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
        @if (s.ytd; as y) {
          <section aria-label="Year to date" class="mt-4 rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">
              Year to date
              <span class="font-normal text-fg-muted"
                >· tax year {{ y.fiscal_year }}, {{ y.months }}
                {{ y.months === 1 ? 'month' : 'months' }}</span
              >
            </h3>
            <dl class="grid grid-cols-2 gap-3 px-3 py-2 text-sm sm:grid-cols-4">
              <div>
                <dt class="text-xs text-fg-muted">Gross</dt>
                <dd class="tabular-nums text-fg">{{ y.gross_minor | money }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Income tax</dt>
                <dd class="tabular-nums text-fg">{{ y.tax_minor | money }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Deductions</dt>
                <dd class="tabular-nums text-fg">{{ y.deductions_minor | money }}</dd>
              </div>
              <div>
                <dt class="text-xs text-fg-muted">Net</dt>
                <dd class="font-medium tabular-nums text-fg" data-testid="ytd-net">
                  {{ y.net_minor | money }}
                </dd>
              </div>
            </dl>
          </section>
        }
        @if (s.leave?.length) {
          <section aria-label="Leave balance" class="mt-4 rounded-md border border-border">
            <h3 class="border-b border-border px-3 py-2 text-sm font-medium text-fg">
              Leave balance
            </h3>
            <table class="w-full text-sm">
              <thead class="text-xs text-fg-muted">
                <tr>
                  <th class="px-3 py-1.5 text-left font-medium">Type</th>
                  <th class="px-3 py-1.5 text-right font-medium">Allowed</th>
                  <th class="px-3 py-1.5 text-right font-medium">Used</th>
                  <th class="px-3 py-1.5 text-right font-medium">Left</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (l of s.leave; track l.code) {
                  <tr>
                    <td class="px-3 py-1.5 text-fg">{{ l.name }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ l.allowed }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ l.used }}</td>
                    <td class="px-3 py-1.5 text-right font-medium tabular-nums">
                      {{ l.remaining }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="border-t border-border px-3 py-2 text-xs text-fg-muted">
              This year's balance as it stands today.
            </p>
          </section>
        }
        @if (s.attendance; as a) {
          <p
            class="mt-4 rounded-md border border-border px-3 py-2 text-sm text-fg"
            data-testid="slip-attendance"
          >
            <span class="font-medium">Attendance this month:</span> {{ attText(a) }}
          </p>
        }
        <section aria-label="Payment" class="mt-4 rounded-md border border-border">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2"
          >
            <h3 class="text-sm font-medium text-fg">Payment</h3>
            <ui-badge [tone]="payState[state()].tone" data-testid="slip-pay-state">{{
              payState[state()].label
            }}</ui-badge>
          </div>
          <div class="flex flex-col gap-3 px-3 py-3 text-sm">
            <p class="text-fg-muted">
              Paid <span class="tabular-nums text-fg">{{ s.paid_minor ?? 0 | money }}</span> of
              <span class="tabular-nums text-fg">{{ s.net_minor | money }}</span>
              @if (owed() > 0) {
                ·
                <span class="tabular-nums text-fg" data-testid="slip-owed"
                  >{{ owed() | money }} still owed</span
                >
              }
            </p>
            @if (s.held) {
              <p
                role="status"
                class="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-fg"
              >
                <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0 text-warning" />
                <span
                  >Held back from bulk payment and the bank file{{
                    s.hold_reason ? ': ' + s.hold_reason : '.'
                  }}</span
                >
              </p>
            }
            @if (actionError(); as err) {
              <p role="alert" class="rounded-md bg-danger-soft px-3 py-2 text-danger">{{ err }}</p>
            }

            @if (canAct() && owed() > 0) {
              <div class="flex flex-wrap items-end gap-3">
                <ui-form-field label="Pay by" for="slip-mode" class="min-w-36">
                  <select
                    uiSelect
                    id="slip-mode"
                    [ngModel]="s.pay_mode"
                    (ngModelChange)="setMode($event)"
                    [disabled]="busy() !== null"
                  >
                    @for (m of modes; track m) {
                      <option [value]="m">{{ mode[m] }}</option>
                    }
                  </select>
                </ui-form-field>
                @if (s.held) {
                  <button
                    uiButton
                    variant="outline"
                    type="button"
                    [loading]="busy() === 'release'"
                    (click)="release()"
                  >
                    Release
                  </button>
                } @else if (owed() > 0) {
                  <ui-form-field label="Hold reason" for="slip-hold-reason" class="min-w-40 flex-1">
                    <input
                      uiInput
                      id="slip-hold-reason"
                      maxlength="300"
                      placeholder="Optional"
                      [(ngModel)]="holdReason"
                    />
                  </ui-form-field>
                  <button
                    uiButton
                    variant="outline"
                    icon="clock"
                    type="button"
                    [loading]="busy() === 'hold'"
                    (click)="hold()"
                  >
                    Hold
                  </button>
                }
              </div>

              @if (canPay()) {
                <form
                  class="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
                  aria-label="Record payment"
                  (submit)="$event.preventDefault(); pay()"
                >
                  <ui-form-field
                    label="Amount"
                    for="slip-amount"
                    required
                    [error]="payTried() ? amountError() : null"
                  >
                    <input
                      uiInput
                      id="slip-amount"
                      inputmode="decimal"
                      [ngModel]="amount()"
                      (ngModelChange)="amount.set($event)"
                      [ngModelOptions]="{ standalone: true }"
                    />
                  </ui-form-field>
                  <ui-form-field
                    label="Paid on"
                    for="slip-paid-on"
                    required
                    [error]="payTried() && !paidOn() ? 'Pick a date.' : null"
                  >
                    <ui-date-picker
                      id="slip-paid-on"
                      [ngModel]="paidOn()"
                      (ngModelChange)="paidOn.set($event)"
                      [ngModelOptions]="{ standalone: true }"
                    />
                  </ui-form-field>
                  <ui-form-field label="Paid by" for="slip-pay-mode">
                    <select
                      uiSelect
                      id="slip-pay-mode"
                      [ngModel]="payMode() ?? s.pay_mode"
                      (ngModelChange)="payMode.set($event)"
                      [ngModelOptions]="{ standalone: true }"
                    >
                      @for (m of modes; track m) {
                        <option [value]="m">{{ mode[m] }}</option>
                      }
                    </select>
                  </ui-form-field>
                  <ui-form-field
                    label="Reference"
                    for="slip-pay-ref"
                    hint="Cheque or receipt number"
                  >
                    <input
                      uiInput
                      id="slip-pay-ref"
                      maxlength="120"
                      [(ngModel)]="payRef"
                      [ngModelOptions]="{ standalone: true }"
                    />
                  </ui-form-field>
                  <div class="flex justify-end sm:col-span-2">
                    <button uiButton type="submit" icon="wallet" [loading]="busy() === 'pay'">
                      Record payment
                    </button>
                  </div>
                </form>
              }
            }

            @if (s.payments?.length) {
              <ul
                class="divide-y divide-border rounded-md border border-border"
                aria-label="Payments"
              >
                @for (p of s.payments; track p.id) {
                  <li class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                    <span class="text-fg"
                      >{{ date(p.paid_on) }} · {{ mode[p.mode] }}
                      @if (p.reference) {
                        <span class="text-xs text-fg-muted">{{ p.reference }}</span>
                      }
                    </span>
                    <span class="tabular-nums">{{ p.amount_minor | money }}</span>
                  </li>
                }
              </ul>
            }
          </div>
        </section>
        @if (s.paid_on) {
          <p class="mt-2 flex items-center gap-1 text-xs text-fg-muted">
            <ui-icon name="circle-check" [size]="14" /> Paid on {{ date(s.paid_on) }}
          </p>
        }
        @if (s.email_count) {
          <p class="mt-1 flex items-center gap-1 text-xs text-fg-muted" data-testid="slip-emailed">
            <ui-icon name="mail" [size]="14" /> Emailed
            {{ s.email_count === 1 ? 'once' : s.email_count + ' times'
            }}{{ s.emailed_at ? ', last on ' + date(s.emailed_at.slice(0, 10)) : '' }}
          </p>
        }
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        @if (canEmail()) {
          <button
            uiButton
            variant="outline"
            icon="mail"
            type="button"
            [disabled]="!slip() || slip()!.held"
            [loading]="emailing()"
            (click)="email()"
          >
            Email
          </button>
        }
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

  // ── Payslips out (D110) ──
  protected readonly attText = attendanceText;
  protected readonly emailing = signal(false);
  protected readonly canEmail = computed(() => {
    const a = this.data.actions;
    return !!a?.email && (a.runStatus === 'paid' || a.runStatus === 'locked');
  });

  protected async email(): Promise<void> {
    const a = this.data.actions;
    if (!a?.email || this.emailing()) return;
    this.emailing.set(true);
    try {
      const res = await firstValueFrom(a.email());
      if (res.sent) {
        this.toast.success('Payslip emailed');
        this.show(await firstValueFrom(this.data.load()));
        a.changed();
      } else if (res.no_email.length) {
        this.toast.warning('No email address', 'Add an email to the staff record first.');
      } else {
        this.toast.warning('Not emailed', 'Release the payslip first.');
      }
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t email the payslip', SLIP_ERRORS[p.code] ?? p.detail);
    } finally {
      this.emailing.set(false);
    }
  }

  // ── Payment (D109) ──
  protected readonly payState = SLIP_PAY_STATE;
  protected readonly modes: PayMode[] = ['bank', 'cash', 'cheque'];
  protected readonly busy = signal<'hold' | 'release' | 'mode' | 'pay' | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected holdReason = '';
  protected payRef = '';
  protected readonly amount = signal('');
  protected readonly paidOn = signal(todayIso());
  protected readonly payMode = signal<PayMode | null>(null);
  protected readonly payTried = signal(false);
  protected readonly state = computed(() => {
    const s = this.slip();
    return s ? slipPayState(s) : 'unpaid';
  });
  protected readonly owed = computed(() => {
    const s = this.slip();
    return s ? s.net_minor - (s.paid_minor ?? 0) : 0;
  });
  protected readonly canAct = computed(() => {
    const a = this.data.actions;
    return !!a && ['computed', 'approved', 'paid'].includes(a.runStatus);
  });
  protected readonly canPay = computed(() => {
    const s = this.slip();
    const a = this.data.actions;
    return !!s && !!a && slipPaymentProblem(s, a.runStatus, null) === null;
  });
  protected readonly amountError = computed(() => {
    const s = this.slip();
    if (!s || !this.data.actions) return null;
    const minor = toMinor(this.amount());
    if (minor === null) return 'Enter an amount.';
    return slipPaymentProblem(s, this.data.actions.runStatus, minor);
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.show(await firstValueFrom(this.data.load()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private show(s: Payslip): void {
    this.slip.set(s);
    const owed = s.net_minor - (s.paid_minor ?? 0);
    this.amount.set(owed > 0 ? fromMinor(owed) : '');
    this.payMode.set(null);
    this.payTried.set(false);
  }

  private async act(
    key: 'hold' | 'release' | 'mode' | 'pay',
    fn: () => Observable<Payslip>,
    done: string,
  ): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(key);
    this.actionError.set(null);
    try {
      this.show(await firstValueFrom(fn()));
      this.data.actions?.changed();
      this.toast.success(done);
      return true;
    } catch (e) {
      const p = toProblem(e);
      this.actionError.set(SLIP_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  protected async hold(): Promise<void> {
    const a = this.data.actions;
    if (!a) return;
    if (await this.act('hold', () => a.hold(this.holdReason.trim() || undefined), 'Payslip held'))
      this.holdReason = '';
  }

  protected release(): void {
    const a = this.data.actions;
    if (a) void this.act('release', () => a.release(), 'Payslip released');
  }

  protected async setMode(mode: PayMode): Promise<void> {
    const a = this.data.actions;
    const s = this.slip();
    if (!a || !s || mode === s.pay_mode) return;
    if (!(await this.act('mode', () => a.setMode(mode), 'Pay mode changed'))) {
      // Put the select back to what the payslip still says.
      this.slip.set({ ...s });
    }
  }

  protected async pay(): Promise<void> {
    const a = this.data.actions;
    const s = this.slip();
    this.payTried.set(true);
    if (!a || !s || this.amountError() || !this.paidOn()) return;
    const input: SlipPaymentInput = {
      amount_minor: toMinor(this.amount())!,
      paid_on: this.paidOn(),
      mode: this.payMode() ?? s.pay_mode,
      reference: this.payRef.trim() || undefined,
    };
    if (await this.act('pay', () => a.pay(input), 'Payment recorded')) this.payRef = '';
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
