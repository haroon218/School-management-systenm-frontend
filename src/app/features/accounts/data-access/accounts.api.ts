import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { AccountsDemoBackend } from './accounts.demo';
import { ExpensesDemoBackend } from './expenses.demo';
import { ReportsDemoBackend } from './reports.demo';
import type {
  Account,
  AccountInput,
  FiscalYear,
  FiscalYearInput,
  Journal,
  JournalAction,
  JournalFilter,
  JournalSummary,
  Ledger,
  PeriodFilter,
  TrialBalance,
  VoucherInput,
} from './accounts.models';
import type {
  Bill,
  BillAction,
  BillFilter,
  BillInput,
  BillPaymentInput,
  BillSummary,
  Income,
  IncomeFilter,
  IncomeInput,
  MoneyAccount,
  MoneyAccountInput,
  Vendor,
  VendorInput,
} from './expenses.models';
import type {
  BalanceSheet,
  Budget,
  BudgetDetail,
  BudgetInput,
  BudgetVariance,
  CashFlow,
  DayBook,
  ProfitLoss,
  Reconciliation,
  ReconciliationDetail,
  ReconciliationInput,
} from './reports.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** General ledger (M14, D052): chart of accounts, fiscal years, vouchers, ledger and trial balance. */
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: AccountsDemoBackend;
  private expensesDemo?: ExpensesDemoBackend;
  private reportsDemo?: ReportsDemoBackend;

  /** Demo mode: one in-memory ledger shared by the expenses and reports demos (they post into it). */
  private backends() {
    const gl = (this.demoBackend ??= new AccountsDemoBackend());
    return {
      gl,
      x: (this.expensesDemo ??= new ExpensesDemoBackend(gl)),
      r: (this.reportsDemo ??= new ReportsDemoBackend(gl)),
    };
  }

  private run<T>(fn: () => T): Observable<T> {
    return defer(() => of(structuredClone(fn()) as T)).pipe(delay(250));
  }

  private demo<T>(fn: (d: AccountsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const { gl } = this.backends();
    return this.run(() => fn(gl));
  }

  private xdemo<T>(fn: (d: ExpensesDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const { x } = this.backends();
    return this.run(() => fn(x));
  }

  private rdemo<T>(fn: (d: ReportsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const { r } = this.backends();
    return this.run(() => fn(r));
  }

  private list<T>(path: string, f: object): Observable<ListResponse<T>> {
    return this.http.get<ListResponse<T>>(`${this.api}${path}`, {
      params: cleanParams({ ...f } as ListParams),
      context: silent(),
    });
  }

  private req<T>(method: string, path: string, body?: unknown, params?: ListParams): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r.data));
  }

  chart(f: { branch_id?: string; as_of?: string } = {}): Observable<Account[]> {
    return this.demo((d) => d.chart(f)) ?? this.req('GET', '/accounts/chart', undefined, f);
  }

  saveAccount(id: string | null, input: AccountInput): Observable<Account> {
    return (
      this.demo((d) => d.saveAccount(id, input)) ??
      (id
        ? this.req('PUT', `/accounts/chart/${id}`, input)
        : this.req('POST', '/accounts/chart', input))
    );
  }

  deleteAccount(id: string): Observable<void> {
    return this.demo((d) => d.deleteAccount(id)) ?? this.req('DELETE', `/accounts/chart/${id}`);
  }

  fiscalYears(): Observable<FiscalYear[]> {
    return this.demo((d) => d.fiscalYears()) ?? this.req('GET', '/accounts/fiscal-years');
  }

  createFiscalYear(input: FiscalYearInput): Observable<FiscalYear> {
    return (
      this.demo((d) => d.createFiscalYear(input)) ??
      this.req('POST', '/accounts/fiscal-years', input)
    );
  }

  /** Locks through a month end; null unlocks every month. */
  lockYear(id: string, through: string | null): Observable<FiscalYear> {
    return (
      this.demo((d) => d.lock(id, through)) ??
      this.req('POST', `/accounts/fiscal-years/${id}/lock`, through ? { through } : {})
    );
  }

  closeYear(id: string): Observable<FiscalYear> {
    return (
      this.demo((d) => d.close(id)) ?? this.req('POST', `/accounts/fiscal-years/${id}/close`, {})
    );
  }

  journals(f: JournalFilter): Observable<ListResponse<JournalSummary>> {
    const demo = this.demo((d) => d.journals(f));
    if (demo) return demo;
    return this.http.get<ListResponse<JournalSummary>>(`${this.api}/accounts/journals`, {
      params: cleanParams({ ...f }),
      context: silent(),
    });
  }

  journal(id: string): Observable<Journal> {
    return this.demo((d) => d.journal(id)) ?? this.req('GET', `/accounts/journals/${id}`);
  }

  saveVoucher(id: string | null, input: VoucherInput): Observable<Journal> {
    return (
      this.demo((d) => d.saveVoucher(id, input)) ??
      (id
        ? this.req('PUT', `/accounts/journals/${id}`, input)
        : this.req('POST', '/accounts/journals', input))
    );
  }

  deleteVoucher(id: string): Observable<void> {
    return this.demo((d) => d.deleteVoucher(id)) ?? this.req('DELETE', `/accounts/journals/${id}`);
  }

  act(id: string, action: JournalAction, reason?: string): Observable<Journal> {
    return (
      this.demo((d) => d.act(id, action, reason)) ??
      this.req('POST', `/accounts/journals/${id}/${action}`, action === 'reject' ? { reason } : {})
    );
  }

  reverse(id: string, body: { date?: string; memo?: string } = {}): Observable<Journal> {
    return (
      this.demo((d) => d.reverse(id, body)) ??
      this.req('POST', `/accounts/journals/${id}/reverse`, body)
    );
  }

  ledger(accountId: string, f: PeriodFilter): Observable<Ledger> {
    return (
      this.demo((d) => d.ledger(accountId, f)) ??
      this.req('GET', '/accounts/ledger', undefined, { account_id: accountId, ...f })
    );
  }

  trialBalance(f: PeriodFilter): Observable<TrialBalance> {
    return (
      this.demo((d) => d.trialBalance(f)) ??
      this.req('GET', '/accounts/trial-balance', undefined, { ...f })
    );
  }

  // ---- 3.8: bank and cash accounts, vendors, bills, other income (D054) ----

  moneyAccounts(f: { branch_id?: string } = {}): Observable<MoneyAccount[]> {
    return (
      this.xdemo((d) => d.moneyAccounts(f)) ??
      this.req('GET', '/accounts/money-accounts', undefined, f)
    );
  }

  saveMoneyAccount(id: string | null, input: MoneyAccountInput): Observable<MoneyAccount> {
    return (
      this.xdemo((d) => d.saveMoneyAccount(id, input)) ??
      (id
        ? this.req('PUT', `/accounts/money-accounts/${id}`, input)
        : this.req('POST', '/accounts/money-accounts', input))
    );
  }

  vendors(f: { q?: string; active?: boolean } = {}): Observable<Vendor[]> {
    return (
      this.xdemo((d) => d.listVendors(f)) ?? this.req('GET', '/accounts/vendors', undefined, f)
    );
  }

  saveVendor(id: string | null, input: VendorInput): Observable<Vendor> {
    return (
      this.xdemo((d) => d.saveVendor(id, input)) ??
      (id
        ? this.req('PUT', `/accounts/vendors/${id}`, input)
        : this.req('POST', '/accounts/vendors', input))
    );
  }

  bills(f: BillFilter): Observable<ListResponse<BillSummary>> {
    return this.xdemo((d) => d.listBills(f)) ?? this.list('/accounts/bills', f);
  }

  bill(id: string): Observable<Bill> {
    return this.xdemo((d) => d.bill(id)) ?? this.req('GET', `/accounts/bills/${id}`);
  }

  saveBill(id: string | null, input: BillInput): Observable<Bill> {
    return (
      this.xdemo((d) => (id ? d.updateBill(id, input) : d.createBill(input))) ??
      (id
        ? this.req('PUT', `/accounts/bills/${id}`, input)
        : this.req('POST', '/accounts/bills', input))
    );
  }

  deleteBill(id: string): Observable<void> {
    return this.xdemo((d) => d.deleteBill(id)) ?? this.req('DELETE', `/accounts/bills/${id}`);
  }

  billAct(id: string, action: BillAction, reason?: string): Observable<Bill> {
    return (
      this.xdemo((d) => d.act(id, action, reason)) ??
      this.req('POST', `/accounts/bills/${id}/${action}`, action === 'reject' ? { reason } : {})
    );
  }

  payBill(id: string, input: BillPaymentInput): Observable<Bill> {
    return (
      this.xdemo((d) => d.pay(id, input)) ??
      this.req('POST', `/accounts/bills/${id}/payments`, input)
    );
  }

  voidBillPayment(id: string, paymentId: string): Observable<Bill> {
    return (
      this.xdemo((d) => d.voidPayment(id, paymentId)) ??
      this.req('POST', `/accounts/bills/${id}/payments/${paymentId}/void`, {})
    );
  }

  incomes(f: IncomeFilter): Observable<ListResponse<Income>> {
    return this.xdemo((d) => d.listIncome(f)) ?? this.list('/accounts/income', f);
  }

  createIncome(input: IncomeInput): Observable<Income> {
    return this.xdemo((d) => d.createIncome(input)) ?? this.req('POST', '/accounts/income', input);
  }

  voidIncome(id: string): Observable<Income> {
    return (
      this.xdemo((d) => d.voidIncome(id)) ?? this.req('POST', `/accounts/income/${id}/void`, {})
    );
  }

  // ---- 3.9: statements, budgets, bank reconciliation (D055) ----

  profitLoss(f: PeriodFilter): Observable<ProfitLoss> {
    return (
      this.rdemo((d) => d.profitLoss(f)) ??
      this.req('GET', '/accounts/reports/profit-loss', undefined, { ...f })
    );
  }

  balanceSheet(f: { as_of?: string; branch_id?: string }): Observable<BalanceSheet> {
    return (
      this.rdemo((d) => d.balanceSheet(f)) ??
      this.req('GET', '/accounts/reports/balance-sheet', undefined, { ...f })
    );
  }

  cashFlow(f: PeriodFilter): Observable<CashFlow> {
    return (
      this.rdemo((d) => d.cashFlow(f)) ??
      this.req('GET', '/accounts/reports/cash-flow', undefined, { ...f })
    );
  }

  dayBook(f: PeriodFilter): Observable<DayBook> {
    return (
      this.rdemo((d) => d.dayBook(f)) ??
      this.req('GET', '/accounts/reports/day-book', undefined, { ...f })
    );
  }

  budgets(f: { fiscal_year_id?: string } = {}): Observable<Budget[]> {
    return (
      this.rdemo((d) => d.listBudgets(f)) ?? this.req('GET', '/accounts/budgets', undefined, f)
    );
  }

  budget(id: string): Observable<BudgetDetail> {
    return this.rdemo((d) => d.budget(id)) ?? this.req('GET', `/accounts/budgets/${id}`);
  }

  saveBudget(id: string | null, input: BudgetInput): Observable<BudgetDetail> {
    return (
      this.rdemo((d) => d.saveBudget(id, input)) ??
      (id
        ? this.req('PUT', `/accounts/budgets/${id}`, input)
        : this.req('POST', '/accounts/budgets', input))
    );
  }

  deleteBudget(id: string): Observable<void> {
    return this.rdemo((d) => d.deleteBudget(id)) ?? this.req('DELETE', `/accounts/budgets/${id}`);
  }

  budgetVariance(id: string, to?: string): Observable<BudgetVariance> {
    return (
      this.rdemo((d) => d.variance(id, to)) ??
      this.req('GET', `/accounts/budgets/${id}/variance`, undefined, { to })
    );
  }

  reconciliations(f: { account_id?: string } = {}): Observable<Reconciliation[]> {
    return (
      this.rdemo((d) => d.listRecons(f)) ??
      this.req('GET', '/accounts/reconciliations', undefined, f)
    );
  }

  reconciliation(id: string): Observable<ReconciliationDetail> {
    return this.rdemo((d) => d.recon(id)) ?? this.req('GET', `/accounts/reconciliations/${id}`);
  }

  startReconciliation(input: ReconciliationInput): Observable<ReconciliationDetail> {
    return (
      this.rdemo((d) => d.startRecon(input)) ?? this.req('POST', '/accounts/reconciliations', input)
    );
  }

  updateReconciliation(id: string, input: ReconciliationInput): Observable<ReconciliationDetail> {
    return (
      this.rdemo((d) => d.updateRecon(id, input)) ??
      this.req('PUT', `/accounts/reconciliations/${id}`, input)
    );
  }

  tickReconciliation(
    id: string,
    body: { clear?: string[]; unclear?: string[] },
  ): Observable<ReconciliationDetail> {
    return (
      this.rdemo((d) => d.tick(id, body)) ??
      this.req('POST', `/accounts/reconciliations/${id}/items`, body)
    );
  }

  completeReconciliation(id: string): Observable<ReconciliationDetail> {
    return (
      this.rdemo((d) => d.completeRecon(id)) ??
      this.req('POST', `/accounts/reconciliations/${id}/complete`, {})
    );
  }

  deleteReconciliation(id: string): Observable<void> {
    return (
      this.rdemo((d) => d.deleteRecon(id)) ?? this.req('DELETE', `/accounts/reconciliations/${id}`)
    );
  }
}
