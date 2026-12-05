import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  formatDate,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { LOAN_MANAGE, PayrollNav, SALARY_MANAGE } from '../components/payroll-nav';
import { LoanDetailDrawer, type LoanDetailData } from '../components/loan-detail.drawer';
import { LoanDrawer, type LoanDrawerData } from '../components/loan.drawer';
import {
  TaxCertificateDrawer,
  type TaxCertificateData,
} from '../components/tax-certificate.drawer';
import { AccountDrawer, type AccountDrawerData } from '../components/account.drawer';
import { SalaryDrawer, type SalaryDrawerData } from '../components/salary.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  LOAN_KIND_LABEL,
  LOAN_STATUS,
  type Loan,
  PAY_MODE_LABEL,
  PAYROLL_ERRORS,
  percentLabel,
  type EmployeeSalary,
  type PayAccount,
  type SalaryRevision,
} from '../data-access/payroll.models';

/** `/payroll/employees/:id` — one person's salary today and its revision history. */
@Component({
  selector: 'app-employee-salary-page',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    PayrollNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = salary();
    <ui-page-header
      [title]="s ? s.employee_name : 'Salary'"
      [description]="s ? s.employee_code + ' · salary and revisions' : undefined"
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: s?.employee_name ?? '…' }]"
    >
      @if (s) {
        <button uiButton variant="outline" icon="file-text" (click)="certificate()">
          Tax certificate
        </button>
        <button *hasPermission="manage" uiButton icon="pencil" (click)="revise()">
          {{ s.history.length ? 'Revise salary' : 'Set salary' }}
        </button>
      }
    </ui-page-header>
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the salary" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!s) {
      <div class="grid gap-5 lg:grid-cols-[2fr_3fr]">
        <ui-card><ui-skeleton class="h-64" /></ui-card>
        <ui-card><ui-skeleton class="h-64" /></ui-card>
      </div>
    } @else {
      <div class="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
        <div class="flex flex-col gap-5">
          <ui-card flush>
            <ui-card-header
              class="px-5 pt-5"
              title="Current salary"
              [subtitle]="
                s.current
                  ? s.current.structure_name + ' · since ' + date(s.current.effective_from)
                  : 'Nothing in force today'
              "
            />
            @if (s.current; as c) {
              <ul class="mt-3 divide-y divide-border border-t border-border text-sm">
                @for (l of c.lines; track l.component_id) {
                  <li class="flex justify-between gap-3 px-5 py-2">
                    <span class="text-fg">
                      {{ l.name }}
                      @if (l.rate_bp != null) {
                        <span class="text-xs text-fg-muted"
                          >{{ percentLabel(l.rate_bp) }} of basic</span
                        >
                      }
                    </span>
                    <span class="tabular-nums" [class.text-danger]="l.kind === 'deduction'"
                      >{{ l.kind === 'deduction' ? '−' : '' }}{{ l.amount_minor | money }}</span
                    >
                  </li>
                }
              </ul>
              <dl
                class="grid grid-cols-3 gap-2 border-t border-border bg-surface-2 px-5 py-3 text-sm"
              >
                <div>
                  <dt class="text-xs text-fg-muted">Gross</dt>
                  <dd class="font-medium text-fg tabular-nums">{{ c.gross_minor | money }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-fg-muted">Deductions</dt>
                  <dd class="font-medium text-fg tabular-nums">{{ c.deductions_minor | money }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-fg-muted">Net pay</dt>
                  <dd class="font-semibold text-fg tabular-nums">{{ c.net_minor | money }}</dd>
                </div>
              </dl>
            } @else {
              <ui-empty-state
                icon="wallet"
                title="No salary in force"
                [description]="
                  s.history.length
                    ? 'The latest revision starts later.'
                    : 'Set a salary to include this person in payroll.'
                "
              />
            }
          </ui-card>
          <ui-card>
            <ui-card-header title="Payment" subtitle="How salary is paid">
              @if (account()) {
                <button
                  *hasPermission="manage"
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="pencil"
                  aria-label="Edit payment details"
                  (click)="editAccount()"
                >
                  Edit
                </button>
              }
            </ui-card-header>
            @if (account(); as a) {
              <dl class="mt-3 grid grid-cols-2 gap-3 text-sm" data-testid="pay-account">
                <div>
                  <dt class="text-xs text-fg-muted">Paid by</dt>
                  <dd class="font-medium text-fg">{{ payMode[a.pay_mode] }}</dd>
                </div>
                @if (a.bank_name) {
                  <div>
                    <dt class="text-xs text-fg-muted">Bank</dt>
                    <dd class="font-medium text-fg">{{ a.bank_name }}</dd>
                  </div>
                  <div class="col-span-2">
                    <dt class="text-xs text-fg-muted">Account</dt>
                    <dd class="font-medium text-fg break-all">{{ a.account_number }}</dd>
                    @if (a.account_title) {
                      <dd class="text-xs text-fg-muted">{{ a.account_title }}</dd>
                    }
                  </div>
                }
              </dl>
            } @else {
              <ui-skeleton class="mt-3 h-12" />
            }
          </ui-card>
          <ui-card>
            <ui-card-header title="Loans and advances" subtitle="Recovered from payroll">
              <button
                *hasPermission="loanManage"
                uiButton
                variant="ghost"
                size="sm"
                icon="plus"
                (click)="newLoan()"
              >
                New
              </button>
            </ui-card-header>
            @if (loans(); as ls) {
              <ul class="mt-3 divide-y divide-border text-sm" data-testid="employee-loans">
                @for (l of ls; track l.id) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-primary-600"
                      (click)="openLoan(l)"
                    >
                      <span>
                        <span class="block font-medium text-fg">{{ kindLabel[l.kind] }}</span>
                        <span class="text-xs text-fg-muted"
                          >{{ l.principal_minor | money }} · {{ loanStatus[l.status].label }}</span
                        >
                      </span>
                      <span class="text-right tabular-nums">
                        <span class="block text-fg">{{ l.outstanding_minor | money }}</span>
                        <span class="text-xs text-fg-muted">left</span>
                      </span>
                    </button>
                  </li>
                } @empty {
                  <li class="py-2 text-fg-muted">No loans or advances.</li>
                }
              </ul>
            } @else {
              <ui-skeleton class="mt-3 h-12" />
            }
          </ui-card>
        </div>

        <ui-card flush>
          <ui-card-header class="px-5 pt-5" title="Revision history" subtitle="Newest first" />
          @if (s.history.length === 0) {
            <ui-empty-state icon="clock" title="No revisions yet" />
          } @else {
            <ul class="mt-3 divide-y divide-border border-t border-border">
              @for (r of s.history; track r.id; let first = $first) {
                <li
                  class="flex flex-wrap items-start gap-3 px-5 py-3"
                  [attr.aria-label]="period(r)"
                >
                  <div class="min-w-48 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-medium text-fg">{{ period(r) }}</span>
                      @if (r.is_current) {
                        <ui-badge tone="success">Current</ui-badge>
                      } @else if (!r.effective_to) {
                        <ui-badge tone="info">Upcoming</ui-badge>
                      }
                    </div>
                    <p class="mt-0.5 text-sm text-fg-muted">
                      {{ r.structure_name }}{{ r.reason ? ' · ' + r.reason : '' }}
                    </p>
                    @if (r.created_by_name) {
                      <p class="mt-0.5 text-xs text-fg-subtle">By {{ r.created_by_name }}</p>
                    }
                  </div>
                  <div class="text-right text-sm tabular-nums">
                    <p class="font-medium text-fg">{{ r.net_minor | money }} net</p>
                    <p class="text-xs text-fg-muted">{{ r.gross_minor | money }} gross</p>
                  </div>
                  @if (first) {
                    <button
                      *hasPermission="manage"
                      uiButton
                      variant="ghost"
                      size="sm"
                      icon="trash"
                      [attr.aria-label]="'Delete revision from ' + date(r.effective_from)"
                      (click)="remove(r)"
                    ></button>
                  }
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class EmployeeSalaryPage {
  readonly id = input.required<string>();
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly manage = SALARY_MANAGE;
  protected readonly percentLabel = percentLabel;
  protected readonly payMode: Record<string, string> = PAY_MODE_LABEL;
  protected readonly salary = signal<EmployeeSalary | null>(null);
  protected readonly account = signal<PayAccount | null>(null);
  protected readonly loans = signal<Loan[] | null>(null);
  protected readonly loanManage = LOAN_MANAGE;
  protected readonly kindLabel: Record<string, string> = LOAN_KIND_LABEL;
  protected readonly loanStatus: Record<string, { label: string }> = LOAN_STATUS;
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.salary.set(null);
    this.account.set(null);
    try {
      const [s, a] = await Promise.all([
        firstValueFrom(this.api.salary(this.id())),
        firstValueFrom(this.api.account(this.id())),
      ]);
      this.salary.set(s);
      this.account.set(a);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
    void this.loadLoans();
  }

  private async loadLoans(): Promise<void> {
    this.loans.set(null);
    try {
      this.loans.set(await firstValueFrom(this.api.loans({ employee_id: this.id() })));
    } catch {
      this.loans.set([]);
    }
  }

  protected certificate(): void {
    const id = this.id();
    this.drawer.open<void, TaxCertificateData, TaxCertificateDrawer>(TaxCertificateDrawer, {
      load: (year) => this.api.taxCertificate(id, year),
      pdf: (year) => this.api.pdf({ certificate: id, year }),
    });
  }

  protected openLoan(l: Loan): void {
    this.drawer
      .open<boolean, LoanDetailData, LoanDetailDrawer>(LoanDetailDrawer, {
        load: () => this.api.loan(l.id),
        cancel: () => this.api.cancelLoan(l.id),
      })
      .closed.subscribe((changed) => changed && void this.loadLoans());
  }

  protected newLoan(): void {
    const s = this.salary();
    if (!s) return;
    this.drawer
      .open<boolean, LoanDrawerData, LoanDrawer>(LoanDrawer, {
        employees: [{ value: s.employee_id, label: s.employee_name, hint: s.employee_code }],
        employeeId: s.employee_id,
        create: (input) => firstValueFrom(this.api.createLoan(input)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Loan recorded');
        void this.loadLoans();
      });
  }

  protected date(iso: string): string {
    return formatDate(iso);
  }

  protected period(r: SalaryRevision): string {
    return r.effective_to
      ? `${formatDate(r.effective_from)} – ${formatDate(r.effective_to)}`
      : `From ${formatDate(r.effective_from)}`;
  }

  protected async revise(): Promise<void> {
    const s = this.salary();
    if (!s) return;
    try {
      const [components, structures] = await Promise.all([
        firstValueFrom(this.api.components()),
        firstValueFrom(this.api.structures()),
      ]);
      this.drawer
        .open<boolean, SalaryDrawerData, SalaryDrawer>(SalaryDrawer, {
          salary: s,
          components,
          structures,
          save: async (input) =>
            this.salary.set(await firstValueFrom(this.api.revise(s.employee_id, input))),
        })
        .closed.subscribe((ok) => ok && this.toast.success('Salary saved'));
    } catch (e) {
      this.toast.error('Couldn’t open the form', toProblem(e).detail);
    }
  }

  protected editAccount(): void {
    const s = this.salary();
    const a = this.account();
    if (!s || !a) return;
    this.drawer
      .open<boolean, AccountDrawerData, AccountDrawer>(AccountDrawer, {
        name: s.employee_name,
        account: a,
        save: async (v) =>
          this.account.set(await firstValueFrom(this.api.setAccount(s.employee_id, v))),
      })
      .closed.subscribe((ok) => ok && this.toast.success('Payment details saved'));
  }

  protected async remove(r: SalaryRevision): Promise<void> {
    const s = this.salary();
    if (!s) return;
    const ok = await this.dialogs.confirm({
      title: 'Delete this revision?',
      message: `The salary from ${formatDate(r.effective_from)} is removed and the previous one continues. Use this only for a revision entered by mistake.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      this.salary.set(await firstValueFrom(this.api.deleteRevision(s.employee_id, r.id)));
      this.toast.success('Revision deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', PAYROLL_ERRORS[p.code] ?? p.detail);
    }
  }
}
