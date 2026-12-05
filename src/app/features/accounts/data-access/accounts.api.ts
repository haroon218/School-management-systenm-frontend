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

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

/** General ledger (M14, D052): chart of accounts, fiscal years, vouchers, ledger and trial balance. */
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: AccountsDemoBackend;

  private demo<T>(fn: (d: AccountsDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new AccountsDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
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
}
