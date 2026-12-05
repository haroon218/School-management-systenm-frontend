import { HttpErrorResponse } from '@angular/common/http';
import type { AccountsDemoBackend, RawAccount, Stored } from './accounts.demo';
import { debitNormal, fiscalYearFor, type AccountType, type SourceType } from './accounts.models';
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
  StatementSection,
  VarianceTotals,
} from './reports.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const invalid = (field: string, message: string) =>
  new HttpErrorResponse({
    status: 422,
    error: {
      type: '',
      title: 'Unprocessable Entity',
      status: 422,
      code: 'validation_failed',
      detail: 'One or more fields are invalid.',
      errors: [{ field, code: 'invalid', message }],
    },
  });

const BRANCHES: Record<string, string> = { 'b-main': 'Main Campus', 'b-north': 'North Campus' };
const START_MONTH = 7;
const now = () => new Date().toISOString();
let seq = 0;
const nid = (p: string) => `${p}-r${++seq}`;
const days = (a: string, b: string) =>
  Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1;

interface Period {
  branch_id?: string;
  from?: string;
  to?: string;
}
type StoredBudget = Omit<
  BudgetDetail,
  'lines' | 'fiscal_year_name' | 'branch_name' | 'total_minor' | 'line_count'
> & {
  lines: { account_id: string; amount_minor: number }[];
};
type StoredRecon = Omit<Reconciliation, 'account_code' | 'account_name' | 'cleared_count'> & {
  cleared: Set<string>;
};

/** Statements, budgets and reconciliation over the demo ledger, with the API's rules (D055). */
export class ReportsDemoBackend {
  private budgets: StoredBudget[] = [];
  private recons: StoredRecon[] = [];

  constructor(private readonly gl: AccountsDemoBackend) {
    const fy = gl.fiscalYears().find((y) => y.is_current)!;
    this.saveBudget(null, {
      fiscal_year_id: fy.id,
      name: 'Annual running costs',
      lines: [
        { account_id: 'ac-5100', amount_minor: 1400000000 },
        { account_id: 'ac-5200', amount_minor: 48000000 },
        { account_id: 'ac-5400', amount_minor: 20000000 },
        { account_id: 'ac-5500', amount_minor: 12000000 },
        { account_id: 'ac-4100', amount_minor: 2700000000 },
      ],
    });
  }

  // ---- statements ----

  profitLoss(f: Period): ProfitLoss {
    const { from, to } = this.period(f);
    const sec = this.sections(
      this.entries(f.branch_id).filter(
        (e) => e.date >= from && e.date <= to && e.source_type !== 'closing',
      ),
      ['income', 'expense'],
    );
    return {
      from,
      to,
      income: sec.income,
      expenses: sec.expense,
      net_minor: sec.income.total_minor - sec.expense.total_minor,
    };
  }

  balanceSheet(f: { as_of?: string; branch_id?: string }): BalanceSheet {
    const asOf = f.as_of ?? this.gl.today;
    const sec = this.sections(
      this.entries(f.branch_id).filter((e) => e.date <= asOf),
      ['asset', 'liability', 'equity', 'income', 'expense'],
    );
    const surplus = sec.income.total_minor - sec.expense.total_minor;
    const le = sec.liability.total_minor + sec.equity.total_minor + surplus;
    return {
      as_of: asOf,
      assets: sec.asset,
      liabilities: sec.liability,
      equity: sec.equity,
      surplus_minor: surplus,
      liabilities_and_equity_minor: le,
      balanced: le === sec.asset.total_minor,
    };
  }

  cashFlow(f: Period): CashFlow {
    const { from, to } = this.period(f);
    const money = new Set(
      this.gl
        .rawAccounts()
        .filter((a) => a.money_kind)
        .map((a) => a.id),
    );
    const net = (e: Stored) =>
      e.lines.reduce(
        (n, l) => (money.has(l.account_id) ? n + l.debit_minor - l.credit_minor : n),
        0,
      );
    const all = this.entries(f.branch_id);
    const opening = all.filter((e) => e.date < from).reduce((n, e) => n + net(e), 0);
    const by = new Map<SourceType, { in: number; out: number; n: number }>();
    for (const e of all.filter((x) => x.date >= from && x.date <= to)) {
      const v = net(e);
      if (!v) continue;
      const r = by.get(e.source_type) ?? { in: 0, out: 0, n: 0 };
      if (v > 0) r.in += v;
      else r.out -= v;
      r.n++;
      by.set(e.source_type, r);
    }
    const rows = [...by.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([source_type, r]) => ({
        source_type,
        inflow_minor: r.in,
        outflow_minor: r.out,
        net_minor: r.in - r.out,
        entries: r.n,
      }));
    const inflow = rows.reduce((n, r) => n + r.inflow_minor, 0);
    const outflow = rows.reduce((n, r) => n + r.outflow_minor, 0);
    return {
      from,
      to,
      opening_minor: opening,
      rows,
      inflow_minor: inflow,
      outflow_minor: outflow,
      closing_minor: opening + inflow - outflow,
    };
  }

  dayBook(f: Period): DayBook {
    const from = f.from ?? f.to ?? this.gl.today;
    const to = f.to ?? from;
    if (from > to) throw invalid('from', 'The start date is after the end date.');
    const entries = this.entries(f.branch_id)
      .filter((e) => e.date >= from && e.date <= to)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || (a.posted_at ?? '').localeCompare(b.posted_at ?? ''),
      )
      .map((e) => ({
        id: e.id,
        number: e.number,
        date: e.date,
        source_type: e.source_type,
        memo: e.memo,
        branch_name: e.branch_name,
        status: e.status,
        total_minor: e.total_minor,
        lines: e.lines.map((l) => {
          const a = this.gl.rawAccount(l.account_id);
          return {
            account_code: a.code,
            account_name: a.name,
            memo: l.memo,
            debit_minor: l.debit_minor,
            credit_minor: l.credit_minor,
          };
        }),
      }));
    const sum = (k: 'debit_minor' | 'credit_minor') =>
      entries.reduce((n, e) => n + e.lines.reduce((m, l) => m + l[k], 0), 0);
    return {
      from,
      to,
      entries,
      debit_minor: sum('debit_minor'),
      credit_minor: sum('credit_minor'),
      truncated: false,
    };
  }

  // ---- budgets ----

  listBudgets(f: { fiscal_year_id?: string } = {}): Budget[] {
    const years = this.gl.fiscalYears();
    return this.budgets
      .filter((b) => !f.fiscal_year_id || b.fiscal_year_id === f.fiscal_year_id)
      .map((b) => this.header(b))
      .sort(
        (a, b) =>
          (years.find((y) => y.id === b.fiscal_year_id)?.start_date ?? '').localeCompare(
            years.find((y) => y.id === a.fiscal_year_id)?.start_date ?? '',
          ) || a.name.localeCompare(b.name),
      );
  }

  budget(id: string): BudgetDetail {
    return this.detail(this.storedBudget(id));
  }

  saveBudget(id: string | null, input: BudgetInput): BudgetDetail {
    const name = input.name.trim();
    if (!name) throw invalid('name', 'Enter a name.');
    if (!this.gl.fiscalYears().some((y) => y.id === input.fiscal_year_id))
      throw invalid('fiscal_year_id', 'Choose a fiscal year.');
    const seen = new Set<string>();
    input.lines.forEach((l, i) => {
      const field = `lines[${i}].account_id`;
      if (seen.has(l.account_id)) throw invalid(field, 'Each account appears once in a budget.');
      seen.add(l.account_id);
      const a = this.gl.rawAccounts().find((x) => x.id === l.account_id);
      if (!a || a.is_group || (a.type !== 'income' && a.type !== 'expense'))
        throw invalid(field, 'Budget income and expense accounts (not groups).');
      if (l.amount_minor < 0) throw invalid(`lines[${i}].amount_minor`, 'Enter zero or more.');
    });
    if (
      this.budgets.some(
        (b) =>
          b.id !== id &&
          b.fiscal_year_id === input.fiscal_year_id &&
          b.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw fail(409, 'budget_exists', 'A budget with this name already exists for that year.');
    const next: StoredBudget = {
      id: id ?? nid('bg'),
      fiscal_year_id: input.fiscal_year_id,
      branch_id: input.branch_id || null,
      name,
      notes: input.notes?.trim() || null,
      lines: input.lines.map((l) => ({ ...l })),
      created_at: id ? this.storedBudget(id).created_at : now(),
    };
    if (id) Object.assign(this.storedBudget(id), next);
    else this.budgets.push(next);
    return this.detail(next);
  }

  deleteBudget(id: string): void {
    this.storedBudget(id);
    this.budgets = this.budgets.filter((b) => b.id !== id);
  }

  variance(id: string, to?: string): BudgetVariance {
    const b = this.storedBudget(id);
    const fy = this.gl.fiscalYears().find((y) => y.id === b.fiscal_year_id)!;
    let day = to ?? this.gl.today;
    if (day > fy.end_date) day = fy.end_date;
    const total = days(fy.start_date, fy.end_date);
    const gone = day < fy.start_date ? 0 : days(fy.start_date, day);
    const pl = this.sections(
      this.entries(b.branch_id ?? undefined).filter(
        (e) => e.date >= fy.start_date && e.date <= day && e.source_type !== 'closing',
      ),
      ['income', 'expense'],
    );
    const actual = new Map(
      [...pl.income.rows, ...pl.expense.rows].map((r) => [r.account_id, r.amount_minor]),
    );
    const zero = (): VarianceTotals => ({
      budget_minor: 0,
      budget_to_date_minor: 0,
      actual_minor: 0,
      variance_minor: 0,
    });
    const out: BudgetVariance = {
      budget: this.header(b),
      from: fy.start_date,
      to: day,
      days_elapsed: gone,
      days_in_year: total,
      rows: [],
      income: zero(),
      expenses: zero(),
    };
    for (const l of this.detail(b).lines) {
      const toDate = Math.floor((l.amount_minor * gone) / total);
      const act = gone ? (actual.get(l.account_id) ?? 0) : 0;
      const v = l.type === 'expense' ? toDate - act : act - toDate;
      out.rows.push({
        ...l,
        budget_to_date_minor: toDate,
        actual_minor: act,
        variance_minor: v,
        used_pct: l.amount_minor ? Math.trunc((act * 100) / l.amount_minor) : 0,
      });
      const t = l.type === 'income' ? out.income : out.expenses;
      t.budget_minor += l.amount_minor;
      t.budget_to_date_minor += toDate;
      t.actual_minor += act;
      t.variance_minor += v;
    }
    return out;
  }

  // ---- reconciliation ----

  listRecons(f: { account_id?: string } = {}): Reconciliation[] {
    return this.recons
      .filter((r) => !f.account_id || r.account_id === f.account_id)
      .sort(
        (a, b) =>
          b.statement_date.localeCompare(a.statement_date) ||
          b.created_at.localeCompare(a.created_at),
      )
      .map((r) => this.reconHeader(r));
  }

  recon(id: string): ReconciliationDetail {
    return this.reconDetail(this.storedRecon(id));
  }

  startRecon(input: ReconciliationInput): ReconciliationDetail {
    const acc = this.gl.rawAccounts().find((a) => a.id === input.account_id);
    if (!acc?.money_kind) throw invalid('account_id', 'Choose a bank or cash account.');
    if (this.recons.some((r) => r.account_id === acc.id && r.status === 'open'))
      throw fail(409, 'reconciliation_open', 'This account already has an open reconciliation.');
    const last = this.lastCompleted(acc.id);
    if (last && input.statement_date <= last.statement_date)
      throw invalid(
        'statement_date',
        `Choose a date after the last reconciled statement (${last.statement_date}).`,
      );
    const r: StoredRecon = {
      id: nid('rc'),
      account_id: acc.id,
      statement_date: input.statement_date,
      statement_balance_minor: input.statement_balance_minor,
      opening_balance_minor: last?.statement_balance_minor ?? 0,
      status: 'open',
      completed_at: null,
      created_at: now(),
      cleared: new Set(),
    };
    this.recons.push(r);
    return this.reconDetail(r);
  }

  updateRecon(id: string, input: ReconciliationInput): ReconciliationDetail {
    const r = this.openRecon(id);
    const last = this.lastCompleted(r.account_id);
    if (last && input.statement_date <= last.statement_date)
      throw invalid('statement_date', 'Choose a date after the last reconciled statement.');
    r.statement_date = input.statement_date;
    r.statement_balance_minor = input.statement_balance_minor;
    const dates = new Map(this.lines(r.account_id).map((l) => [l.id, l.date]));
    for (const lid of [...r.cleared])
      if ((dates.get(lid) ?? '') > r.statement_date) r.cleared.delete(lid);
    return this.reconDetail(r);
  }

  tick(id: string, body: { clear?: string[]; unclear?: string[] }): ReconciliationDetail {
    const r = this.openRecon(id);
    const lines = new Map(this.lines(r.account_id).map((l) => [l.id, l]));
    for (const lid of body.clear ?? []) {
      const l = lines.get(lid);
      if (!l || l.date > r.statement_date)
        throw invalid(
          'clear',
          'Only posted lines on this account up to the statement date can be cleared.',
        );
      if (this.recons.some((o) => o.id !== r.id && o.cleared.has(lid)))
        throw fail(409, 'line_cleared', 'A line was already cleared in another reconciliation.');
      r.cleared.add(lid);
    }
    for (const lid of body.unclear ?? []) r.cleared.delete(lid);
    return this.reconDetail(r);
  }

  completeRecon(id: string): ReconciliationDetail {
    const r = this.openRecon(id);
    if (this.reconDetail(r).difference_minor !== 0)
      throw fail(422, 'not_balanced', 'The cleared balance doesn’t match the statement yet.');
    r.status = 'completed';
    r.completed_at = now();
    return this.reconDetail(r);
  }

  deleteRecon(id: string): void {
    this.openRecon(id);
    this.recons = this.recons.filter((r) => r.id !== id);
  }

  // ---- helpers ----

  private period(f: Period): { from: string; to: string } {
    const to = f.to ?? this.gl.today;
    const from = f.from ?? fiscalYearFor(to, START_MONTH).start;
    if (from > to) throw invalid('from', 'The start date is after the end date.');
    return { from, to };
  }

  private entries(branch?: string): Stored[] {
    return this.gl.posted().filter((e) => !branch || e.branch_id === branch);
  }

  private sections<T extends AccountType>(
    entries: Stored[],
    types: T[],
  ): Record<T, StatementSection> {
    const sums = new Map<string, { d: number; c: number }>();
    for (const e of entries)
      for (const l of e.lines) {
        const s = sums.get(l.account_id) ?? { d: 0, c: 0 };
        s.d += l.debit_minor;
        s.c += l.credit_minor;
        sums.set(l.account_id, s);
      }
    const accts = this.gl.rawAccounts();
    const kids = (p: string | null) =>
      accts.filter((a) => a.parent_id === p).sort((a, b) => a.code.localeCompare(b.code));
    const out = {} as Record<T, StatementSection>;
    for (const t of types) out[t] = { type: t, rows: [], total_minor: 0 };
    const walk = (a: RawAccount, depth: number, rows: StatementSection['rows']) => {
      const pos = rows.length;
      rows.push(null!);
      const own = sums.get(a.id) ?? { d: 0, c: 0 };
      let d = own.d;
      let c = own.c;
      for (const k of kids(a.id)) {
        const s = walk(k, depth + 1, rows);
        d += s.d;
        c += s.c;
      }
      if (!d && !c) rows.splice(pos, 1);
      else
        rows[pos] = {
          account_id: a.id,
          parent_id: a.parent_id,
          code: a.code,
          name: a.name,
          is_group: a.is_group,
          depth,
          amount_minor: debitNormal(a.type) ? d - c : c - d,
        };
      return { d, c };
    };
    for (const root of kids(null)) {
      const sec = out[root.type as T];
      if (!sec) continue;
      walk(root, 0, sec.rows);
    }
    for (const t of types)
      out[t].total_minor = out[t].rows
        .filter((r) => !r.is_group)
        .reduce((n, r) => n + r.amount_minor, 0);
    return out;
  }

  private header(b: StoredBudget): Budget {
    const d = this.detail(b);
    const { lines: _lines, ...rest } = d;
    void _lines;
    return rest;
  }

  private detail(b: StoredBudget): BudgetDetail {
    const lines = b.lines
      .map((l) => {
        const a = this.gl.rawAccount(l.account_id);
        return {
          account_id: a.id,
          code: a.code,
          name: a.name,
          type: a.type,
          amount_minor: l.amount_minor,
        };
      })
      .sort((x, y) => x.code.localeCompare(y.code));
    return {
      id: b.id,
      fiscal_year_id: b.fiscal_year_id,
      fiscal_year_name: this.gl.fiscalYears().find((y) => y.id === b.fiscal_year_id)?.name ?? '',
      branch_id: b.branch_id,
      branch_name: b.branch_id ? (BRANCHES[b.branch_id] ?? b.branch_id) : null,
      name: b.name,
      notes: b.notes,
      total_minor: lines.reduce((n, l) => n + l.amount_minor, 0),
      line_count: lines.length,
      created_at: b.created_at,
      lines,
    };
  }

  private storedBudget(id: string): StoredBudget {
    const b = this.budgets.find((x) => x.id === id);
    if (!b) throw fail(404, 'not_found', 'Budget not found.');
    return b;
  }

  /** Posted lines on an account; ids are entry:line. */
  private lines(accountId: string) {
    return this.gl
      .posted()
      .flatMap((e) =>
        e.lines.map((l, i) => ({
          id: `${e.id}:${i}`,
          entry_id: e.id,
          number: e.number,
          date: e.date,
          posted_at: e.posted_at ?? '',
          source_type: e.source_type,
          memo: l.memo ?? e.memo,
          debit_minor: l.debit_minor,
          credit_minor: l.credit_minor,
          account_id: l.account_id,
        })),
      )
      .filter((l) => l.account_id === accountId)
      .sort((a, b) => a.date.localeCompare(b.date) || a.posted_at.localeCompare(b.posted_at));
  }

  private lastCompleted(accountId: string): StoredRecon | undefined {
    return this.recons
      .filter((r) => r.account_id === accountId && r.status === 'completed')
      .sort((a, b) => b.statement_date.localeCompare(a.statement_date))[0];
  }

  private storedRecon(id: string): StoredRecon {
    const r = this.recons.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Reconciliation not found.');
    return r;
  }

  private openRecon(id: string): StoredRecon {
    const r = this.storedRecon(id);
    if (r.status !== 'open')
      throw fail(409, 'invalid_status', 'A completed reconciliation can’t be changed.');
    return r;
  }

  private reconHeader(r: StoredRecon): Reconciliation {
    const a = this.gl.rawAccount(r.account_id);
    const { cleared, ...rest } = r;
    return { ...rest, account_code: a.code, account_name: a.name, cleared_count: cleared.size };
  }

  private reconDetail(r: StoredRecon): ReconciliationDetail {
    const elsewhere = new Set(
      this.recons.filter((o) => o.id !== r.id).flatMap((o) => [...o.cleared]),
    );
    const lines = this.lines(r.account_id)
      .filter((l) => l.date <= r.statement_date && !elsewhere.has(l.id))
      .map((l) => ({
        id: l.id,
        entry_id: l.entry_id,
        number: l.number,
        date: l.date,
        source_type: l.source_type,
        memo: l.memo,
        debit_minor: l.debit_minor,
        credit_minor: l.credit_minor,
        cleared: r.cleared.has(l.id),
      }))
      .filter((l) => r.status === 'open' || l.cleared);
    let cd = 0;
    let cc = 0;
    let ud = 0;
    let uc = 0;
    for (const l of lines)
      if (l.cleared) {
        cd += l.debit_minor;
        cc += l.credit_minor;
      } else {
        ud += l.debit_minor;
        uc += l.credit_minor;
      }
    const bal = r.opening_balance_minor + cd - cc;
    return {
      ...this.reconHeader(r),
      lines,
      cleared_debit_minor: cd,
      cleared_credit_minor: cc,
      cleared_balance_minor: bal,
      difference_minor: r.statement_balance_minor - bal,
      uncleared_debit_minor: ud,
      uncleared_credit_minor: uc,
      truncated: false,
    };
  }
}
