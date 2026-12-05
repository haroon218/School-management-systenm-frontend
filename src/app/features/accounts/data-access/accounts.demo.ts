import { HttpErrorResponse } from '@angular/common/http';
import type { ListResponse } from '../../../core/http/api.models';
import { addDays, addMonths, todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  debitNormal,
  fiscalYearFor,
  isMonthEnd,
  type Account,
  type AccountInput,
  type AccountType,
  type FiscalYear,
  type FiscalYearInput,
  type Journal,
  type JournalAction,
  type JournalFilter,
  type JournalSummary,
  type Ledger,
  type LineInput,
  type PeriodFilter,
  type SourceType,
  type TrialBalance,
  type TrialRow,
  type VoucherInput,
} from './accounts.models';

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
const ME = 'Sana Malik';
const START_MONTH = 7;

type Seed = [
  code: string,
  name: string,
  parent: string,
  type: AccountType,
  key: string,
  group: boolean,
];
const SEED: Seed[] = [
  ['1000', 'Assets', '', 'asset', '', true],
  ['1100', 'Cash and bank', '1000', 'asset', '', true],
  ['1110', 'Cash in hand', '1100', 'asset', 'cash', false],
  ['1120', 'Bank accounts', '1100', 'asset', 'bank', false],
  ['1200', 'Fees receivable', '1000', 'asset', 'fees_receivable', false],
  ['1300', 'Staff loans and advances', '1000', 'asset', 'staff_loans', false],
  ['1400', 'Prepayments and deposits', '1000', 'asset', '', false],
  ['1500', 'Fixed assets', '1000', 'asset', '', false],
  ['2000', 'Liabilities', '', 'liability', '', true],
  ['2100', 'Salaries payable', '2000', 'liability', 'salaries_payable', false],
  ['2200', 'Income tax withheld', '2000', 'liability', 'tax_payable', false],
  ['2300', 'Accounts payable', '2000', 'liability', 'accounts_payable', false],
  ['2400', 'Fees received in advance', '2000', 'liability', 'fee_advances', false],
  ['2500', 'Security deposits held', '2000', 'liability', '', false],
  ['3000', 'Equity', '', 'equity', '', true],
  ['3100', 'Owner’s capital', '3000', 'equity', '', false],
  ['3200', 'Retained earnings', '3000', 'equity', 'retained_earnings', false],
  ['4000', 'Income', '', 'income', '', true],
  ['4100', 'Fee income', '4000', 'income', 'fee_income', false],
  ['4200', 'Late fee fines', '4000', 'income', 'fine_income', false],
  ['4300', 'Other income', '4000', 'income', 'other_income', false],
  ['5000', 'Expenses', '', 'expense', '', true],
  ['5100', 'Salaries and wages', '5000', 'expense', 'salaries_expense', false],
  ['5200', 'Utilities', '5000', 'expense', '', false],
  ['5300', 'Rent', '5000', 'expense', '', false],
  ['5400', 'Repairs and maintenance', '5000', 'expense', '', false],
  ['5500', 'Stationery and supplies', '5000', 'expense', '', false],
  ['5600', 'Transport', '5000', 'expense', '', false],
  ['5700', 'Fee discounts and write-offs', '5000', 'expense', 'fee_discounts', false],
  ['5900', 'Miscellaneous expenses', '5000', 'expense', '', false],
];

interface StoredLine {
  account_id: string;
  debit_minor: number;
  credit_minor: number;
  memo: string | null;
}
export type Stored = Omit<Journal, 'lines'> & { lines: StoredLine[] };
export type RawAccount = Omit<
  Account,
  'depth' | 'used' | 'debit_minor' | 'credit_minor' | 'balance_minor'
>;

let seq = 0;
const nid = (p: string) => `${p}-${++seq}`;
const now = () => new Date().toISOString();

/** In-memory ledger for demo mode: same rules as the API (D052), seeded with a term of activity. */
export class AccountsDemoBackend {
  private accounts: RawAccount[] = SEED.map(([code, name, parent, type, key, group]) => ({
    id: `ac-${code}`,
    parent_id: parent ? `ac-${parent}` : null,
    code,
    name,
    type,
    is_group: group,
    system_key: key || null,
    is_active: true,
    description: null,
    money_kind: key === 'cash' || key === 'bank' ? key : null,
  }));
  private years: Omit<FiscalYear, 'is_current'>[] = [];
  private entries: Stored[] = [];
  private voucherNo = 0;
  readonly today = todayIso();

  constructor() {
    const cur = fiscalYearFor(this.today, START_MONTH);
    const prev = fiscalYearFor(addDays(cur.start, -1), START_MONTH);
    for (const y of [prev, cur])
      this.years.push({
        id: `fy-${y.start.slice(0, 4)}`,
        name: y.name,
        start_date: y.start,
        end_date: y.end,
        status: 'open',
        locked_through: null,
        closed_at: null,
      });
    const a = (code: string) => `ac-${code}`;
    const post = (
      date: string,
      branch: string,
      source: SourceType,
      memo: string,
      lines: [string, number, number][],
    ) => {
      const e = this.store(
        {
          branch_id: branch,
          date,
          memo,
          lines: lines.map(([c, d, k]) => ({ account_id: a(c), debit_minor: d, credit_minor: k })),
        },
        source,
      );
      this.postEntry(e);
    };
    // Last year: opening capital and a year of fees and salaries.
    post(prev.start, 'b-main', 'manual', 'Opening bank balance', [
      ['1120', 500000000, 0],
      ['3100', 0, 500000000],
    ]);
    post(addDays(prev.end, -30), 'b-main', 'fee_payment', 'Fees collected (year)', [
      ['1120', 1800000000, 0],
      ['4100', 0, 1800000000],
    ]);
    post(addDays(prev.end, -1), 'b-main', 'payroll', 'Salaries (year)', [
      ['5100', 1350000000, 0],
      ['1120', 0, 1350000000],
    ]);
    // This year, month by month up to today.
    let m = cur.start;
    let i = 0;
    while (m <= this.today) {
      const day = (d: number) => (addDays(m, d) <= this.today ? addDays(m, d) : this.today);
      const month = new Date(m + 'T00:00:00Z').toLocaleString('en-GB', {
        month: 'long',
        timeZone: 'UTC',
      });
      post(day(9), 'b-main', 'fee_payment', `${month} fees collected`, [
        ['1110', 42000000, 0],
        ['1120', 118000000, 0],
        ['4100', 0, 160000000],
      ]);
      post(day(9), 'b-north', 'fee_payment', `${month} fees collected`, [
        ['1120', 64000000, 0],
        ['4100', 0, 64000000],
      ]);
      post(day(14), 'b-main', 'manual', `${month} electricity bill`, [
        ['5200', 3850000 + i * 120000, 0],
        ['1120', 0, 3850000 + i * 120000],
      ]);
      if (addDays(m, 27) <= this.today)
        post(day(27), 'b-main', 'payroll', `${month} salaries`, [
          ['5100', 112000000, 0],
          ['2200', 0, 4200000],
          ['1120', 0, 107800000],
        ]);
      m = addMonths(m, 1);
      i++;
    }
    this.store(
      {
        branch_id: 'b-main',
        date: this.today,
        memo: 'Stationery for exams',
        submit: true,
        lines: [
          { account_id: a('5500'), debit_minor: 1850000, credit_minor: 0 },
          { account_id: a('1110'), debit_minor: 0, credit_minor: 1850000 },
        ],
      },
      'manual',
    );
    this.store(
      {
        branch_id: 'b-north',
        date: this.today,
        memo: 'Van repair (draft)',
        lines: [
          { account_id: a('5400'), debit_minor: 2400000, credit_minor: 0 },
          { account_id: a('2300'), debit_minor: 0, credit_minor: 2400000 },
        ],
      },
      'manual',
    );
  }

  // ---- chart ----

  chart(f: { branch_id?: string; as_of?: string }): Account[] {
    const sums = new Map<string, { d: number; c: number }>();
    for (const e of this.postedEntries()) {
      if (f.branch_id && e.branch_id !== f.branch_id) continue;
      if (f.as_of && e.date > f.as_of) continue;
      for (const l of e.lines) {
        const s = sums.get(l.account_id) ?? { d: 0, c: 0 };
        s.d += l.debit_minor;
        s.c += l.credit_minor;
        sums.set(l.account_id, s);
      }
    }
    const used = new Set(this.entries.flatMap((e) => e.lines.map((l) => l.account_id)));
    const out: Account[] = [];
    const walk = (parent: string | null, depth: number): { d: number; c: number } => {
      const tot = { d: 0, c: 0 };
      for (const r of this.children(parent)) {
        const idx = out.length;
        const acc: Account = {
          ...r,
          depth,
          used: used.has(r.id),
          debit_minor: 0,
          credit_minor: 0,
          balance_minor: 0,
        };
        out.push(acc);
        const own = sums.get(r.id) ?? { d: 0, c: 0 };
        const sub = walk(r.id, depth + 1);
        const d = own.d + sub.d;
        const c = own.c + sub.c;
        out[idx] = {
          ...acc,
          debit_minor: d,
          credit_minor: c,
          balance_minor: debitNormal(r.type) ? d - c : c - d,
        };
        tot.d += d;
        tot.c += c;
      }
      return tot;
    };
    walk(null, 0);
    return out;
  }

  saveAccount(id: string | null, input: AccountInput): Account {
    const code = input.code.trim();
    if (!/^[A-Za-z0-9.-]{1,20}$/.test(code))
      throw invalid('code', 'Use up to 20 letters, digits, dots or dashes.');
    if (!input.name.trim()) throw invalid('name', 'Enter a name.');
    const existing = id ? this.account(id) : null;
    let type = input.type;
    if (input.parent_id) {
      const parent = this.accounts.find((a) => a.id === input.parent_id);
      if (!parent) throw invalid('parent_id', 'The parent account doesn’t exist.');
      if (!parent.is_group)
        throw invalid('parent_id', 'Only a group account can have accounts under it.');
      type = parent.type;
      for (
        let p: RawAccount | undefined = parent;
        p;
        p = this.accounts.find((a) => a.id === p!.parent_id)
      )
        if (p.id === id) throw invalid('parent_id', 'An account can’t sit under itself.');
    } else if (!type) throw invalid('type', 'Choose a type for a top-level account.');
    if (this.accounts.some((a) => a.code.toLowerCase() === code.toLowerCase() && a.id !== id))
      throw fail(409, 'account_code_taken', 'Another account already uses this code.');
    if (existing?.system_key && input.is_active === false)
      throw fail(409, 'system_account', 'Built-in accounts can’t be deactivated.');
    const next: RawAccount = {
      id: id ?? nid('ac'),
      parent_id: input.parent_id,
      code,
      name: input.name.trim(),
      type: type!,
      is_group: existing ? existing.is_group : input.is_group,
      system_key: existing?.system_key ?? null,
      is_active: input.is_active ?? true,
      description: input.description?.trim() || null,
    };
    if (existing) {
      if (existing.type !== next.type && this.children(existing.id).length)
        throw invalid('parent_id', 'Move the accounts under it first.');
      Object.assign(existing, next);
    } else this.accounts.push(next);
    return this.chart({}).find((a) => a.id === next.id)!;
  }

  deleteAccount(id: string): void {
    const a = this.account(id);
    if (a.system_key) throw fail(409, 'system_account', 'Built-in accounts can’t be deleted.');
    if (this.entries.some((e) => e.lines.some((l) => l.account_id === id)))
      throw fail(409, 'account_in_use', 'This account has journal lines; deactivate it instead.');
    if (this.children(id).length)
      throw fail(409, 'account_has_children', 'Move or delete the accounts under it first.');
    this.accounts = this.accounts.filter((x) => x.id !== id);
  }

  // ---- fiscal years ----

  fiscalYears(): FiscalYear[] {
    return [...this.years]
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((y) => this.toYear(y));
  }

  createFiscalYear(input: FiscalYearInput): FiscalYear {
    if (!input.start_date.endsWith('-01'))
      throw invalid('start_date', 'Start on the 1st of a month.');
    if (!isMonthEnd(input.end_date)) throw invalid('end_date', 'End on the last day of a month.');
    const months =
      (Number(input.end_date.slice(0, 4)) - Number(input.start_date.slice(0, 4))) * 12 +
      Number(input.end_date.slice(5, 7)) -
      Number(input.start_date.slice(5, 7)) +
      1;
    if (months < 1 || months > 18) throw invalid('end_date', 'A fiscal year runs 1 to 18 months.');
    if (this.years.some((y) => y.start_date <= input.end_date && input.start_date <= y.end_date))
      throw fail(409, 'fiscal_year_overlap', 'This overlaps another fiscal year.');
    const y = {
      id: nid('fy'),
      name: input.name.trim(),
      start_date: input.start_date,
      end_date: input.end_date,
      status: 'open' as const,
      locked_through: null,
      closed_at: null,
    };
    this.years.push(y);
    return this.toYear(y);
  }

  lock(id: string, through: string | null): FiscalYear {
    const y = this.year(id);
    if (y.status === 'closed') throw fail(409, 'year_closed', `${y.name} is closed.`);
    if (through) {
      if (!isMonthEnd(through))
        throw invalid('through', 'Lock whole months: pick the last day of a month.');
      if (through < y.start_date || through > y.end_date)
        throw invalid('through', `Pick a month inside ${y.name}.`);
      if ((!y.locked_through || through > y.locked_through) && this.openIn(y.start_date, through))
        throw fail(
          409,
          'open_vouchers',
          'Approve, reject or delete the draft and pending vouchers in these months first.',
        );
    }
    y.locked_through = through;
    return this.toYear(y);
  }

  close(id: string): FiscalYear {
    const y = this.year(id);
    if (y.status === 'closed') throw fail(409, 'year_closed', `${y.name} is already closed.`);
    if (y.end_date >= this.today)
      throw fail(422, 'year_not_over', `${y.name} can be closed once it has ended.`);
    if (this.openIn(y.start_date, y.end_date))
      throw fail(
        409,
        'open_vouchers',
        'Approve, reject or delete the draft and pending vouchers in this year first.',
      );
    const retained = this.accounts.find((a) => a.system_key === 'retained_earnings')!;
    for (const branch of Object.keys(BRANCHES)) {
      const net = new Map<string, number>();
      for (const e of this.postedEntries())
        if (e.branch_id === branch && e.date >= y.start_date && e.date <= y.end_date)
          for (const l of e.lines) {
            const t = this.account(l.account_id).type;
            if (t === 'income' || t === 'expense')
              net.set(l.account_id, (net.get(l.account_id) ?? 0) + l.debit_minor - l.credit_minor);
          }
      const lines: LineInput[] = [];
      let profit = 0;
      for (const [acc, n] of net) {
        if (!n) continue;
        lines.push({ account_id: acc, debit_minor: n < 0 ? -n : 0, credit_minor: n > 0 ? n : 0 });
        profit -= n;
      }
      if (!lines.length) continue;
      lines.push({
        account_id: retained.id,
        debit_minor: profit < 0 ? -profit : 0,
        credit_minor: profit > 0 ? profit : 0,
      });
      const e = this.store(
        {
          branch_id: branch,
          date: y.end_date,
          memo: `Closing ${y.name}`,
          lines: lines.filter((l) => l.debit_minor || l.credit_minor),
        },
        'closing',
      );
      this.postEntry(e);
    }
    y.status = 'closed';
    y.closed_at = now();
    return this.toYear(y);
  }

  // ---- journals ----

  journals(f: JournalFilter): ListResponse<JournalSummary> {
    const q = f.q?.trim().toLowerCase();
    const rows = this.entries
      .filter(
        (e) =>
          (!f.branch_id || e.branch_id === f.branch_id) &&
          (!f.status || e.status === f.status) &&
          (!f.source_type || e.source_type === f.source_type) &&
          (!f.from || e.date >= f.from) &&
          (!f.to || e.date <= f.to) &&
          (!f.account_id || e.lines.some((l) => l.account_id === f.account_id)) &&
          (!q ||
            (e.number ?? '').toLowerCase().includes(q) ||
            (e.memo ?? '').toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.created_at.localeCompare(a.created_at) ||
          b.id.localeCompare(a.id),
      );
    const limit = f.limit ?? 25;
    const offset = Number(f.cursor ?? 0);
    const page = rows.slice(offset, offset + limit);
    const more = rows.length > offset + limit;
    return {
      data: page.map((e) => this.summary(e)),
      meta: { has_more: more, next_cursor: more ? String(offset + limit) : undefined, limit },
    };
  }

  journal(id: string): Journal {
    return this.full(this.entry(id));
  }

  saveVoucher(id: string | null, input: VoucherInput): Journal {
    if (!id) return this.full(this.store(input, 'manual'));
    const e = this.entry(id);
    if (e.source_type !== 'manual' || (e.status !== 'draft' && e.status !== 'rejected'))
      throw fail(409, 'invalid_status', `A ${e.status} journal can't be edited.`);
    const fy = this.check(input);
    Object.assign(e, {
      branch_id: input.branch_id,
      branch_name: BRANCHES[input.branch_id] ?? input.branch_id,
      date: input.date,
      memo: input.memo?.trim() || null,
      fiscal_year_id: fy.id,
      lines: input.lines.map((l) => ({ ...l, memo: l.memo ?? null })),
      total_minor: input.lines.reduce((a, l) => a + l.debit_minor, 0),
      status: input.submit ? 'pending' : 'draft',
      submitted_at: input.submit ? now() : null,
      reject_reason: null,
      decided_at: null,
      decided_by_name: '',
    });
    return this.full(e);
  }

  deleteVoucher(id: string): void {
    const e = this.entry(id);
    if (e.status !== 'draft' && e.status !== 'rejected')
      throw fail(409, 'invalid_status', `A ${e.status} journal can't be deleted.`);
    this.entries = this.entries.filter((x) => x.id !== id);
  }

  act(id: string, action: JournalAction, reason?: string): Journal {
    const e = this.entry(id);
    const from = action === 'submit' ? 'draft' : 'pending';
    if (e.status !== from)
      throw fail(409, 'invalid_status', `A ${e.status} journal can't be ${action}ed.`);
    if (action === 'submit') {
      e.status = 'pending';
      e.submitted_at = now();
    } else if (action === 'reject') {
      if (!reason?.trim()) throw invalid('reason', 'Say why it’s rejected.');
      e.status = 'rejected';
      e.reject_reason = reason.trim();
      e.decided_at = now();
      e.decided_by_name = ME;
    } else {
      this.check(e);
      e.decided_at = now();
      e.decided_by_name = ME;
      this.postEntry(e);
    }
    return this.full(e);
  }

  reverse(id: string, body: { date?: string; memo?: string }): Journal {
    const e = this.entry(id);
    if (e.status !== 'posted')
      throw fail(409, 'invalid_status', `A ${e.status} journal can't be reversed.`);
    if (e.source_type !== 'manual')
      throw fail(
        409,
        'not_manual',
        'Automatic postings are reversed from the fee, payroll or expense record.',
      );
    const r = this.store(
      {
        branch_id: e.branch_id,
        date: body.date ?? this.today,
        memo: body.memo?.trim() || `Reversal of ${e.number}`,
        lines: e.lines.map((l) => ({
          account_id: l.account_id,
          debit_minor: l.credit_minor,
          credit_minor: l.debit_minor,
        })),
      },
      'reversal',
    );
    r.reversal_of = { id: e.id, number: e.number };
    this.postEntry(r);
    e.status = 'reversed';
    e.reversed_by = { id: r.id, number: r.number };
    return this.full(r);
  }

  // ---- reports ----

  ledger(accountId: string, f: PeriodFilter): Ledger {
    const acc = this.chart({ branch_id: f.branch_id }).find((a) => a.id === accountId);
    if (!acc) throw fail(404, 'not_found', 'Account not found.');
    const { from, to } = this.period(f);
    const ids = new Set([accountId, ...this.descendants(accountId)]);
    const sign = (d: number, c: number) => (debitNormal(acc.type) ? d - c : c - d);
    let opening = 0;
    let debit = 0;
    let credit = 0;
    const rows: Ledger['lines'] = [];
    const posted = this.postedEntries()
      .filter((e) => !f.branch_id || e.branch_id === f.branch_id)
      .sort(
        (a, b) => a.date.localeCompare(b.date) || (a.number ?? '').localeCompare(b.number ?? ''),
      );
    for (const e of posted)
      for (const l of e.lines) {
        if (!ids.has(l.account_id) || e.date > to) continue;
        if (e.date < from) {
          opening += sign(l.debit_minor, l.credit_minor);
          continue;
        }
        debit += l.debit_minor;
        credit += l.credit_minor;
        rows.push({
          entry_id: e.id,
          number: e.number,
          date: e.date,
          source_type: e.source_type,
          branch_name: e.branch_name,
          memo: l.memo ?? e.memo,
          account_code: this.account(l.account_id).code,
          debit_minor: l.debit_minor,
          credit_minor: l.credit_minor,
          balance_minor: 0,
        });
      }
    let run = opening;
    for (const r of rows) r.balance_minor = run += sign(r.debit_minor, r.credit_minor);
    return {
      account: acc,
      from,
      to,
      opening_minor: opening,
      debit_minor: debit,
      credit_minor: credit,
      closing_minor: run,
      lines: rows,
      truncated: false,
    };
  }

  trialBalance(f: PeriodFilter): TrialBalance {
    const { from, to } = this.period(f);
    const sums = new Map<string, { o: number; d: number; c: number }>();
    for (const e of this.postedEntries()) {
      if ((f.branch_id && e.branch_id !== f.branch_id) || e.date > to) continue;
      for (const l of e.lines) {
        const s = sums.get(l.account_id) ?? { o: 0, d: 0, c: 0 };
        if (e.date < from) s.o += l.debit_minor - l.credit_minor;
        else {
          s.d += l.debit_minor;
          s.c += l.credit_minor;
        }
        sums.set(l.account_id, s);
      }
    }
    const rows: TrialRow[] = [];
    for (const a of [...this.accounts].sort((x, y) => x.code.localeCompare(y.code))) {
      const s = sums.get(a.id);
      if (!s || (!s.o && !s.d && !s.c)) continue;
      const close = s.o + s.d - s.c;
      rows.push({
        account_id: a.id,
        code: a.code,
        name: a.name,
        type: a.type,
        opening_minor: s.o,
        debit_minor: s.d,
        credit_minor: s.c,
        closing_debit_minor: close > 0 ? close : 0,
        closing_credit_minor: close < 0 ? -close : 0,
      });
    }
    const sum = (k: keyof TrialRow) => rows.reduce((t, r) => t + (r[k] as number), 0);
    const out = {
      from,
      to,
      rows,
      debit_minor: sum('debit_minor'),
      credit_minor: sum('credit_minor'),
      closing_debit_minor: sum('closing_debit_minor'),
      closing_credit_minor: sum('closing_credit_minor'),
    };
    return {
      ...out,
      balanced:
        out.debit_minor === out.credit_minor &&
        out.closing_debit_minor === out.closing_credit_minor,
    };
  }

  // ---- for the expenses demo (D054) ----

  /** An account as stored (404 when missing). */
  rawAccount(id: string): RawAccount {
    return this.account(id);
  }

  rawAccounts(): RawAccount[] {
    return this.accounts;
  }

  /** Adds a posting account under a group with the next free code (step 10). */
  addAccountUnder(parentId: string, name: string, extra: Partial<RawAccount> = {}): RawAccount {
    const parent = this.account(parentId);
    const codes = new Set(this.accounts.map((a) => a.code));
    let n = Math.max(
      Number(parent.code),
      ...this.children(parentId).map((a) => Number(a.code) || 0),
    );
    do n += 10;
    while (codes.has(String(n)));
    const a: RawAccount = {
      id: nid('ac'),
      parent_id: parentId,
      code: String(n),
      name,
      type: parent.type,
      is_group: false,
      system_key: null,
      is_active: true,
      description: null,
      money_kind: null,
      ...extra,
    };
    this.accounts.push(a);
    return a;
  }

  /** Records and posts an automatic entry (strict period checks); returns its id and voucher number. */
  autoPost(
    branch: string,
    date: string,
    source: SourceType,
    memo: string,
    lines: [account: string, debit: number, credit: number, memo?: string | null][],
    sourceId: string,
  ): { id: string; number: string } {
    const e = this.store(
      {
        branch_id: branch,
        date,
        memo,
        lines: lines.map(([account_id, debit_minor, credit_minor, m]) => ({
          account_id,
          debit_minor,
          credit_minor,
          memo: m ?? undefined,
        })),
      },
      source,
    );
    e.source_id = sourceId;
    e.created_by_name = '';
    this.postEntry(e);
    return { id: e.id, number: e.number! };
  }

  /** Mirrors a posted automatic entry today and marks it reversed. */
  autoReverse(id: string, memo: string): void {
    const e = this.entry(id);
    if (e.status !== 'posted') return;
    const r = this.store(
      {
        branch_id: e.branch_id,
        date: this.today,
        memo,
        lines: e.lines.map((l) => ({
          account_id: l.account_id,
          debit_minor: l.credit_minor,
          credit_minor: l.debit_minor,
          memo: l.memo ?? undefined,
        })),
      },
      e.source_type,
    );
    r.source_id = e.source_id;
    r.reversal_of = { id: e.id, number: e.number };
    this.postEntry(r);
    e.status = 'reversed';
    e.reversed_by = { id: r.id, number: r.number };
  }

  /** Posted (and reversed) entries, for the reports demo. */
  posted(): Stored[] {
    return this.postedEntries();
  }

  /** Debit balance of an account from posted entries (optionally one branch). */
  debitBalance(id: string, branch?: string): number {
    let n = 0;
    for (const e of this.postedEntries())
      if (!branch || e.branch_id === branch)
        for (const l of e.lines) if (l.account_id === id) n += l.debit_minor - l.credit_minor;
    return n;
  }

  // ---- helpers ----

  private period(f: PeriodFilter): { from: string; to: string } {
    const cur = fiscalYearFor(this.today, START_MONTH);
    return { from: f.from ?? cur.start, to: f.to ?? this.today };
  }

  private postedEntries(): Stored[] {
    return this.entries.filter((e) => e.status === 'posted' || e.status === 'reversed');
  }

  private children(parent: string | null): RawAccount[] {
    return this.accounts
      .filter((a) => a.parent_id === parent)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  private descendants(id: string): string[] {
    return this.children(id).flatMap((c) => [c.id, ...this.descendants(c.id)]);
  }

  private account(id: string): RawAccount {
    const a = this.accounts.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Account not found.');
    return a;
  }

  private year(id: string): Omit<FiscalYear, 'is_current'> {
    const y = this.years.find((x) => x.id === id);
    if (!y) throw fail(404, 'not_found', 'Fiscal year not found.');
    return y;
  }

  private toYear(y: Omit<FiscalYear, 'is_current'>): FiscalYear {
    return { ...y, is_current: y.start_date <= this.today && this.today <= y.end_date };
  }

  private entry(id: string): Stored {
    const e = this.entries.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Journal not found.');
    return e;
  }

  private openIn(from: string, to: string): boolean {
    return this.entries.some(
      (e) => (e.status === 'draft' || e.status === 'pending') && e.date >= from && e.date <= to,
    );
  }

  /** Validates lines, accounts and the period, like the API's check. */
  private check(
    input: {
      date: string;
      lines: Pick<LineInput, 'account_id' | 'debit_minor' | 'credit_minor'>[];
    },
    closing = false,
  ): Omit<FiscalYear, 'is_current'> {
    if (input.lines.length < 2) throw invalid('lines', 'A journal needs at least two lines.');
    let d = 0;
    let c = 0;
    input.lines.forEach((l, i) => {
      if (l.debit_minor < 0 || l.credit_minor < 0 || l.debit_minor > 0 === l.credit_minor > 0)
        throw invalid(`lines[${i}]`, 'Each line is either a debit or a credit, above zero.');
      d += l.debit_minor;
      c += l.credit_minor;
    });
    if (d !== c) throw invalid('lines', 'Debits and credits must be equal.');
    input.lines.forEach((l, i) => {
      const a = this.accounts.find((x) => x.id === l.account_id);
      if (!a) throw invalid(`lines[${i}].account_id`, 'Choose an account from the chart.');
      if (a.is_group)
        throw invalid(
          `lines[${i}].account_id`,
          `${a.code} ${a.name} is a group; post to an account under it.`,
        );
      if (!a.is_active) throw invalid(`lines[${i}].account_id`, `${a.code} ${a.name} is inactive.`);
    });
    const fy = this.years.find((y) => y.start_date <= input.date && input.date <= y.end_date);
    if (!fy) throw fail(422, 'no_fiscal_year', 'No fiscal year covers this date; add one first.');
    if (fy.status === 'closed') throw fail(422, 'year_closed', `${fy.name} is closed.`);
    if (!closing && fy.locked_through && input.date <= fy.locked_through)
      throw fail(422, 'period_locked', `The books are locked through ${fy.locked_through}.`);
    return fy;
  }

  private store(input: VoucherInput, source: SourceType): Stored {
    const fy = this.check(input, source === 'closing');
    const e: Stored = {
      id: nid('je'),
      number: null,
      date: input.date,
      branch_id: input.branch_id,
      branch_name: BRANCHES[input.branch_id] ?? input.branch_id,
      source_type: source,
      memo: input.memo?.trim() || null,
      status: input.submit ? 'pending' : 'draft',
      total_minor: input.lines.reduce((a, l) => a + l.debit_minor, 0),
      created_at: now(),
      created_by_name: ME,
      fiscal_year_id: fy.id,
      source_id: null,
      lines: input.lines.map((l) => ({ ...l, memo: l.memo ?? null })),
      submitted_at: input.submit ? now() : null,
      decided_by_name: '',
      decided_at: null,
      reject_reason: null,
      posted_at: null,
      reversal_of: null,
      reversed_by: null,
    };
    this.entries.push(e);
    return e;
  }

  private postEntry(e: Stored): void {
    e.status = 'posted';
    e.posted_at = now();
    e.number = `VCH-${String(++this.voucherNo).padStart(5, '0')}`;
  }

  private summary(e: Stored): JournalSummary {
    const {
      id,
      number,
      date,
      branch_id,
      branch_name,
      source_type,
      memo,
      status,
      total_minor,
      created_at,
      created_by_name,
    } = e;
    return {
      id,
      number,
      date,
      branch_id,
      branch_name,
      source_type,
      memo,
      status,
      total_minor,
      created_at,
      created_by_name,
    };
  }

  private full(e: Stored): Journal {
    return {
      ...e,
      lines: e.lines.map((l, i) => {
        const a = this.account(l.account_id);
        return {
          ...l,
          line_no: i + 1,
          account_code: a.code,
          account_name: a.name,
          account_type: a.type,
        };
      }),
    };
  }
}
