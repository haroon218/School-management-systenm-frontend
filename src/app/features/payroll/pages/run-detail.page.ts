import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { ApprovalProgress } from '../../../shared/approvals/approval-progress';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  formatDate,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiStatCard,
} from '../../../shared/ui';
import { saveBlob } from '../../../shared/utils/download';
import { PayDrawer, type PayDrawerData } from '../components/pay.drawer';
import {
  PayslipDrawer,
  type PayslipDrawerData,
  type PayslipPayActions,
} from '../components/payslip.drawer';
import { RUN_APPROVE, RUN_MANAGE, SALARY_VIEW } from '../data-access/payroll.perms';
import { PayrollApi } from '../data-access/payroll.api';
import {
  PAY_MODE_LABEL,
  periodLabel,
  RUN_ERRORS,
  RUN_STATUS,
  SLIP_PAY_STATE,
  slipPayState,
  emailResultText,
  type RunStatus,
  type PayrollRun,
  type PayslipRow,
  type RunAction,
} from '../data-access/payroll.models';

/** `/payroll/runs/:id` — a month's payroll: totals, workflow actions and payslips. */
@Component({
  selector: 'app-run-detail-page',
  imports: [
    ApprovalProgress,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = run();
    <ui-page-header
      [title]="r ? label(r.period) : 'Payroll run'"
      [description]="r ? r.branch_name : undefined"
      [breadcrumbs]="[
        { label: 'Payroll', link: '/payroll' },
        { label: 'Runs', link: '/payroll/runs' },
        { label: r ? label(r.period) : '…' },
      ]"
    >
      @if (r) {
        <a
          uiButton
          variant="outline"
          icon="receipt"
          [routerLink]="['/payroll/runs', r.id, 'one-time']"
        >
          One-time pay
        </a>
        <button
          uiButton
          variant="outline"
          icon="download"
          [loading]="busy() === 'pdf'"
          [disabled]="!r.employees"
          (click)="downloadAll()"
        >
          Payslips PDF
        </button>
        @if (r.status === 'approved' || r.status === 'paid' || r.status === 'locked') {
          <button
            *hasPermission="manage"
            uiButton
            variant="outline"
            icon="download"
            [loading]="busy() === 'csv'"
            (click)="bankFile()"
          >
            Bank file
          </button>
        }
        @if (r.status === 'paid' || r.status === 'locked') {
          <button
            *hasPermission="manage"
            uiButton
            variant="outline"
            icon="mail"
            [loading]="busy() === 'email'"
            (click)="emailAll()"
          >
            Email payslips
          </button>
        }
        @switch (r.status) {
          @case ('computed') {
            <button
              *hasPermission="manage"
              uiButton
              variant="outline"
              icon="rotate-ccw"
              [loading]="busy() === 'compute'"
              (click)="recompute()"
            >
              Recompute
            </button>
            <button
              *hasPermission="approve"
              uiButton
              icon="check"
              [loading]="busy() === 'approve'"
              (click)="act('approve')"
            >
              Approve
            </button>
          }
          @case ('approved') {
            <button
              *hasPermission="approve"
              uiButton
              variant="outline"
              [loading]="busy() === 'reopen'"
              (click)="act('reopen')"
            >
              Reopen
            </button>
            <button *hasPermission="manage" uiButton icon="wallet" (click)="pay()">
              Mark paid
            </button>
          }
          @case ('paid') {
            <button
              *hasPermission="approve"
              uiButton
              icon="key"
              [loading]="busy() === 'lock'"
              (click)="act('lock')"
            >
              Lock
            </button>
          }
        }
      }
    </ui-page-header>

    @if (r) {
      <app-approval-progress
        type="payroll_run"
        [subjectId]="r.id"
        [version]="r.status"
        class="mb-5 block"
      />
    }

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the run" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!r) {
      <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        @for (i of [1, 2, 3, 4]; track i) {
          <ui-card><ui-skeleton class="h-14" /></ui-card>
        }
      </div>
      <ui-card><ui-skeleton class="h-64" /></ui-card>
    } @else {
      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
        <ui-badge [tone]="status[r.status].tone" data-testid="run-status">{{
          status[r.status].label
        }}</ui-badge>
        @if (r.computed_by_name) {
          <span>Computed by {{ r.computed_by_name }}</span>
        }
        @if (r.approved_by_name) {
          <span>Approved by {{ r.approved_by_name }}</span>
        }
        @if (r.paid_on) {
          <span>Paid {{ date(r.paid_on) }}{{ r.payment_ref ? ' · ' + r.payment_ref : '' }}</span>
        }
        @if (r.emailed_count) {
          <span data-testid="run-emailed"
            >{{ r.emailed_count }} of {{ r.employees }} payslips emailed</span
          >
        }
        @if (r.status === 'computed' || r.status === 'draft') {
          <button
            *hasPermission="manage"
            uiButton
            variant="ghost"
            size="sm"
            icon="trash"
            class="ml-auto"
            (click)="remove()"
          >
            Delete run
          </button>
        }
      </div>

      <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ui-stat-card label="Payslips" icon="users" [value]="r.employees" />
        <ui-stat-card
          label="Gross"
          icon="wallet"
          [value]="r.gross_minor | money: { compact: true }"
        />
        <ui-stat-card
          label="Deductions"
          icon="receipt"
          tone="warning"
          [value]="r.deductions_minor | money: { compact: true }"
        />
        <ui-stat-card
          label="Net pay"
          icon="circle-check"
          tone="success"
          [value]="r.net_minor | money: { compact: true }"
        />
      </div>
      @if (r.employer_minor) {
        <p class="-mt-2 mb-5 text-sm text-fg-muted" data-testid="employer-cost">
          The school also pays {{ r.employer_minor | money }} into staff schemes, so this payroll
          costs {{ r.gross_minor + r.employer_minor | money }} in all.
        </p>
      }

      @if (paidStage(r) && (r.outstanding_minor ?? 0) > 0) {
        <div
          role="status"
          data-testid="run-outstanding"
          class="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-surface-2 px-4 py-3 text-sm text-fg"
        >
          <ui-icon name="wallet" [size]="16" class="text-fg-muted" />
          <span
            ><span class="font-medium tabular-nums">{{ r.outstanding_minor ?? 0 | money }}</span>
            still to pay</span
          >
          @if (r.held_count) {
            <span class="text-fg-muted"
              >· {{ r.held_count }}
              {{ r.held_count === 1 ? 'payslip is' : 'payslips are' }} held</span
            >
          }
          @if (r.status === 'paid') {
            <span class="text-fg-muted">· open a payslip to pay it before locking the run</span>
          }
        </div>
      }

      @if (r.skipped.length) {
        <div
          role="status"
          class="mb-5 rounded-md border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-fg"
        >
          <p class="flex items-center gap-2 font-medium">
            <ui-icon name="warning" [size]="16" class="text-warning" />
            {{ r.skipped.length }} staff
            {{ r.skipped.length === 1 ? 'member has' : 'members have' }} no salary for this month
            and {{ r.skipped.length === 1 ? 'was' : 'were' }} left out
          </p>
          <ul class="mt-1 flex flex-wrap gap-x-4 gap-y-1 pl-6">
            @for (s of r.skipped; track s.employee_id) {
              <li>
                @if (canSalary) {
                  <a
                    class="text-primary-600 hover:underline"
                    [routerLink]="['/payroll/employees', s.employee_id]"
                    >{{ s.employee_name }}</a
                  >
                } @else {
                  {{ s.employee_name }}
                }
              </li>
            }
          </ul>
        </div>
      }

      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="r.payslips"
          clickable
          (rowClick)="openSlip($event)"
        >
          <ng-template uiCell="employee_name" let-row>
            <span class="block text-fg">{{ row.employee_name }}</span>
            <span class="text-xs text-fg-muted"
              >{{ row.employee_code
              }}{{ row.designation_name ? ' · ' + row.designation_name : '' }}</span
            >
          </ng-template>
          <ng-template uiCell="payable_days" let-row>
            {{ row.payable_days }}
            @if (row.unpaid_leave_days || row.absent_days) {
              <ui-badge tone="warning" class="ml-1"
                >−{{ row.unpaid_leave_days + row.absent_days }}</ui-badge
              >
            }
          </ng-template>
          <ng-template uiCell="gross_minor" let-row>
            <span class="tabular-nums">{{ row.gross_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="deductions_minor" let-row>
            <span class="tabular-nums">{{ row.deductions_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="net_minor" let-row>
            <span class="font-medium text-fg tabular-nums">{{ row.net_minor | money }}</span>
          </ng-template>
          <ng-template uiCell="pay_mode" let-row>
            {{ mode[row.pay_mode] }}
            @if (paidStage(r) || row.held) {
              @let st = payState[slipState(row)];
              <ui-badge [tone]="st.tone" class="ml-1">{{ st.label }}</ui-badge>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="users"
            title="No payslips"
            description="Give staff salaries, then recompute."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class RunDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly manage = RUN_MANAGE;
  protected readonly approve = RUN_APPROVE;
  private readonly auth = inject(AuthService);
  protected readonly canSalary = this.auth.canAny(SALARY_VIEW);
  private readonly canManage = this.auth.canAny(RUN_MANAGE);
  protected readonly status: Record<string, (typeof RUN_STATUS)[RunStatus]> = RUN_STATUS;
  protected readonly mode: Record<string, string> = PAY_MODE_LABEL;
  protected readonly label = periodLabel;
  protected readonly payState = SLIP_PAY_STATE;
  protected readonly slipState = slipPayState;
  protected readonly run = signal<PayrollRun | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);

  protected readonly columns: TableColumn<PayslipRow>[] = [
    { key: 'employee_name', header: 'Staff member' },
    { key: 'payable_days', header: 'Paid days', class: 'hidden md:table-cell' },
    { key: 'gross_minor', header: 'Gross', align: 'right', class: 'hidden sm:table-cell' },
    {
      key: 'deductions_minor',
      header: 'Deductions',
      align: 'right',
      class: 'hidden lg:table-cell',
    },
    { key: 'net_minor', header: 'Net', align: 'right' },
    { key: 'pay_mode', header: 'Paid by', class: 'hidden sm:table-cell' },
  ];

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.run.set(null);
    try {
      this.run.set(await firstValueFrom(this.api.run(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  /** Approved runs onwards show what is paid and still owed (D109). */
  protected paidStage(r: PayrollRun): boolean {
    return r.status === 'approved' || r.status === 'paid' || r.status === 'locked';
  }

  /** Re-reads the run quietly so totals and badges follow a payslip change. */
  private async refresh(): Promise<void> {
    try {
      this.run.set(await firstValueFrom(this.api.run(this.id())));
    } catch {
      // The drawer already showed the change; the next load picks it up.
    }
  }

  private async step(key: string, fn: () => Promise<PayrollRun>, done: string): Promise<void> {
    this.busy.set(key);
    try {
      this.run.set(await fn());
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t update the run', RUN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected recompute(): Promise<void> {
    return this.step(
      'compute',
      () => firstValueFrom(this.api.recompute(this.id())),
      'Payroll recomputed',
    );
  }

  protected act(action: RunAction): Promise<void> {
    const done = { approve: 'Run approved', reopen: 'Run reopened', lock: 'Run locked' }[action];
    return this.step(action, () => firstValueFrom(this.api.transition(this.id(), action)), done);
  }

  protected pay(): void {
    const r = this.run();
    if (!r) return;
    this.drawer
      .open<boolean, PayDrawerData, PayDrawer>(PayDrawer, {
        run: r,
        pay: async (paidOn, ref) =>
          this.run.set(await firstValueFrom(this.api.pay(r.id, paidOn, ref))),
      })
      .closed.subscribe((ok) => ok && this.toast.success('Run marked paid'));
  }

  protected async emailAll(): Promise<void> {
    const r = this.run();
    if (!r) return;
    const again = r.emailed_count
      ? ` ${r.emailed_count} were emailed before and will get it again.`
      : '';
    const ok = await this.dialogs.confirm({
      title: 'Email payslips?',
      message: `Each staff member on the ${periodLabel(r.period)} run gets their payslip in full by email. Held payslips are skipped.${again}`,
      confirmText: 'Email payslips',
    });
    if (!ok) return;
    this.busy.set('email');
    try {
      const res = await firstValueFrom(this.api.emailPayslips(r.id));
      const missing = res.no_email.map((n) => n.employee_name).join(', ');
      if (res.no_email.length)
        this.toast.warning(emailResultText(res), `No email address for ${missing}.`);
      else this.toast.success(emailResultText(res));
      await this.refresh();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t email payslips', RUN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const r = this.run();
    if (!r) return;
    const ok = await this.dialogs.confirm({
      title: 'Delete this run?',
      message: `The ${periodLabel(r.period)} payslips for ${r.branch_name} are removed. You can start the month again.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteRun(r.id));
      this.toast.success('Run deleted');
      void this.router.navigate(['/payroll/runs']);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', RUN_ERRORS[p.code] ?? p.detail);
    }
  }

  protected openSlip(row: PayslipRow): void {
    const runId = this.id();
    const status = this.run()?.status;
    const actions: PayslipPayActions | undefined =
      this.canManage && status
        ? {
            runStatus: status,
            hold: (reason) => this.api.holdPayslip(runId, row.id, reason),
            release: () => this.api.releasePayslip(runId, row.id),
            setMode: (mode) => this.api.setPayMode(runId, row.id, mode),
            pay: (input) => this.api.paySlip(runId, row.id, input),
            email: () => this.api.emailPayslips(runId, [row.id]),
            changed: () => void this.refresh(),
          }
        : undefined;
    this.drawer.open<void, PayslipDrawerData, PayslipDrawer>(PayslipDrawer, {
      title: row.employee_name,
      load: () => this.api.payslip(runId, row.id),
      pdf: () => this.api.pdf({ run: runId, payslip: row.id }),
      actions,
    });
  }

  private async download(key: string, fn: () => Promise<Blob>, name: string): Promise<void> {
    this.busy.set(key);
    try {
      saveBlob(await fn(), name);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t download', RUN_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }

  protected downloadAll(): Promise<void> {
    const r = this.run()!;
    return this.download(
      'pdf',
      () => firstValueFrom(this.api.pdf({ run: r.id })),
      `payslips-${r.period}.pdf`,
    );
  }

  protected bankFile(): Promise<void> {
    const r = this.run()!;
    return this.download(
      'csv',
      () => firstValueFrom(this.api.bankFile(r.id)),
      `salaries-${r.branch_name.toLowerCase().replace(/\s+/g, '-')}-${r.period}.csv`,
    );
  }
}
