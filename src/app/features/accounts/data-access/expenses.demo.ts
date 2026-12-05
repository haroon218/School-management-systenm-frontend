import { HttpErrorResponse } from '@angular/common/http';
import type { ListResponse } from '../../../core/http/api.models';
import { addDays } from '../../../shared/ui/date-picker/date-utils';
import type { AccountsDemoBackend, RawAccount } from './accounts.demo';
import type {
  Bill,
  BillAction,
  BillFilter,
  BillInput,
  BillPayment,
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
const PREFIX: Record<string, string> = { 'b-main': '', 'b-north': 'NC-' };
const ME = 'Sana Malik';
const now = () => new Date().toISOString();
const opt = (s?: string | null) => s?.trim() || null;

let seq = 0;
const nid = (p: string) => `${p}-x${++seq}`;

type StoredBill = Omit<Bill, 'lines' | 'payments' | 'vendor_name' | 'due_minor' | 'branch_name'> & {
  lines: { account_id: string; description: string | null; amount_minor: number }[];
  payments: (Omit<BillPayment, 'money_account_name' | 'journal_number'> & { journal_id: string })[];
};
type StoredIncome = Omit<
  Income,
  | 'branch_name'
  | 'income_account_code'
  | 'income_account_name'
  | 'money_account_name'
  | 'journal_number'
> & { journal_id: string };

/** In-memory bills, vendors and other income for demo mode, posting into the demo ledger (D054). */
export class ExpensesDemoBackend {
  private vendors: Omit<Vendor, 'outstanding_minor'>[] = [];
  private bills: StoredBill[] = [];
  private incomes: StoredIncome[] = [];
  private bank = new Map<string, { bank_name: string | null; account_number: string | null }>();
  private numbers: Record<string, number> = {};

  constructor(private readonly gl: AccountsDemoBackend) {
    const today = gl.today;
    const a = (code: string) => `ac-${code}`;
    this.bank.set(a('1120'), { bank_name: 'Meezan Bank', account_number: '0102-334455' });
    const v = (name: string, phone: string, contact: string | null = null) =>
      this.saveVendor(null, { name, phone, contact: contact ?? undefined }).id;
    const stationers = v('Paramount Stationers', '0300-1112233', 'Imran');
    const power = v('City Electric Supply', '042-111-000-111');
    const builders = v('Fixit Builders', '0321-4445566', 'Khalid');
    // A paid bill, a part-paid one, one awaiting approval and a rejected one.
    const paid = this.createBill({
      branch_id: 'b-main',
      vendor_id: stationers,
      bill_date: addDays(today, -20),
      reference: 'PS-8812',
      lines: [
        { account_id: a('5500'), amount_minor: 4250000, description: 'Exam answer sheets' },
        { account_id: a('5500'), amount_minor: 750000, description: 'Board markers' },
      ],
      submit: true,
    });
    this.act(paid.id, 'approve');
    this.pay(paid.id, {
      money_account_id: a('1120'),
      paid_on: addDays(today, -15),
      amount_minor: 5000000,
      reference: 'CHQ 4410',
    });
    const part = this.createBill({
      branch_id: 'b-main',
      vendor_id: builders,
      bill_date: addDays(today, -12),
      due_date: addDays(today, -2),
      memo: 'Roof leak repair',
      lines: [{ account_id: a('5400'), amount_minor: 12000000 }],
      submit: true,
    });
    this.act(part.id, 'approve');
    this.pay(part.id, {
      money_account_id: a('1110'),
      paid_on: addDays(today, -10),
      amount_minor: 4000000,
    });
    this.createBill({
      branch_id: 'b-north',
      vendor_id: power,
      bill_date: addDays(today, -3),
      due_date: addDays(today, 10),
      reference: 'Ref 22-901',
      lines: [{ account_id: a('5200'), amount_minor: 2890000, description: 'Electricity' }],
      submit: true,
    });
    const rej = this.createBill({
      branch_id: 'b-main',
      bill_date: addDays(today, -6),
      memo: 'Sports day tents',
      lines: [{ account_id: a('5900'), amount_minor: 1800000 }],
      submit: true,
    });
    this.act(rej.id, 'reject', 'Attach the quotation and resubmit.');
    this.createIncome({
      branch_id: 'b-main',
      received_on: addDays(today, -8),
      income_account_id: a('4300'),
      money_account_id: a('1110'),
      amount_minor: 1500000,
      received_from: 'Hall hire — wedding',
    });
  }

  // ---- money accounts ----

  moneyAccounts(f: { branch_id?: string } = {}): MoneyAccount[] {
    return this.gl
      .rawAccounts()
      .filter((a) => a.money_kind)
      .sort((x, y) => x.code.localeCompare(y.code))
      .map((a) => this.toMoney(a, f.branch_id));
  }

  saveMoneyAccount(id: string | null, input: MoneyAccountInput): MoneyAccount {
    const name = input.name.trim();
    if (!name) throw invalid('name', 'Enter a name.');
    let acc: RawAccount;
    if (id) {
      acc = this.gl.rawAccount(id);
      if (!acc.money_kind) throw fail(404, 'not_found', 'Account not found.');
      if (acc.system_key && input.is_active === false)
        throw fail(409, 'system_account', 'Built-in accounts can’t be deactivated.');
      acc.name = name;
      acc.is_active = input.is_active ?? true;
      acc.money_kind = input.kind;
    } else {
      acc = this.gl.addAccountUnder('ac-1100', name, { money_kind: input.kind });
    }
    this.bank.set(
      acc.id,
      input.kind === 'bank'
        ? { bank_name: opt(input.bank_name), account_number: opt(input.account_number) }
        : { bank_name: null, account_number: null },
    );
    return this.toMoney(acc);
  }

  // ---- vendors ----

  listVendors(f: { q?: string; active?: boolean } = {}): Vendor[] {
    const q = f.q?.trim().toLowerCase();
    return this.vendors
      .filter(
        (v) =>
          (!q || v.name.toLowerCase().includes(q)) &&
          (f.active === undefined || v.is_active === f.active),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((v) => this.toVendor(v));
  }

  saveVendor(id: string | null, input: VendorInput): Vendor {
    const name = input.name.trim();
    if (!name) throw invalid('name', 'Enter a name.');
    if (this.vendors.some((v) => v.name.toLowerCase() === name.toLowerCase() && v.id !== id))
      throw fail(409, 'vendor_exists', 'A vendor with this name already exists.');
    const next = {
      id: id ?? nid('vn'),
      name,
      contact: opt(input.contact),
      phone: opt(input.phone),
      email: opt(input.email),
      tax_number: opt(input.tax_number),
      address: opt(input.address),
      is_active: input.is_active ?? true,
    };
    if (id) Object.assign(this.vendor(id), next);
    else this.vendors.push(next);
    return this.toVendor(next);
  }

  // ---- bills ----

  listBills(f: BillFilter): ListResponse<BillSummary> {
    const q = f.q?.trim().toLowerCase();
    const rows = this.bills
      .map((b) => this.summary(b))
      .filter(
        (b) =>
          (!f.branch_id || b.branch_id === f.branch_id) &&
          (!f.vendor_id || b.vendor_id === f.vendor_id) &&
          (!f.status || b.status === f.status) &&
          (!f.unpaid || b.due_minor > 0) &&
          (!f.from || b.bill_date >= f.from) &&
          (!f.to || b.bill_date <= f.to) &&
          (!q ||
            [b.number, b.memo, b.reference, b.vendor_name].some((s) =>
              (s ?? '').toLowerCase().includes(q),
            )),
      )
      .sort((a, b) => b.bill_date.localeCompare(a.bill_date) || b.id.localeCompare(a.id));
    const limit = f.limit ?? 25;
    const offset = Number(f.cursor ?? 0);
    const more = rows.length > offset + limit;
    return {
      data: rows.slice(offset, offset + limit),
      meta: { has_more: more, next_cursor: more ? String(offset + limit) : undefined, limit },
    };
  }

  bill(id: string): Bill {
    return this.full(this.stored(id));
  }

  createBill(input: BillInput): Bill {
    this.checkBill(input);
    const b: StoredBill = {
      id: nid('bl'),
      number: this.next('bill', input.branch_id),
      ...this.fields(input),
      paid_minor: 0,
      payments: [],
      reject_reason: null,
      created_by_name: ME,
      decided_by_name: '',
      decided_at: null,
      voided_at: null,
      journal_entry_id: null,
      journal_number: null,
      created_at: now(),
    };
    this.bills.push(b);
    return this.full(b);
  }

  updateBill(id: string, input: BillInput): Bill {
    const b = this.stored(id);
    if (b.status === 'approved' || b.status === 'void')
      throw fail(409, 'invalid_status', `A ${b.status} bill can't be edited.`);
    if (b.branch_id !== input.branch_id)
      throw invalid('branch_id', 'A bill’s branch can’t change; it’s numbered for its branch.');
    this.checkBill(input);
    Object.assign(b, this.fields(input), {
      reject_reason: null,
      decided_by_name: '',
      decided_at: null,
    });
    return this.full(b);
  }

  deleteBill(id: string): void {
    const b = this.stored(id);
    if (b.status !== 'draft' && b.status !== 'rejected')
      throw fail(409, 'invalid_status', `A ${b.status} bill can't be deleted.`);
    this.bills = this.bills.filter((x) => x.id !== id);
  }

  act(id: string, action: BillAction, reason?: string): Bill {
    const b = this.stored(id);
    const bad = (verb: string) =>
      fail(409, 'invalid_status', `A ${b.status} bill can't be ${verb}.`);
    if (action === 'submit') {
      if (b.status !== 'draft' && b.status !== 'rejected') throw bad('submitted');
      b.status = 'pending';
      b.submitted_at = now();
    } else if (action === 'reject') {
      if (b.status !== 'pending') throw bad('rejected');
      if (!reason?.trim()) throw invalid('reason', 'Say why it’s rejected.');
      Object.assign(b, {
        status: 'rejected',
        reject_reason: reason.trim(),
        decided_by_name: ME,
        decided_at: now(),
      });
    } else if (action === 'approve') {
      if (b.status !== 'draft' && b.status !== 'pending') throw bad('approved');
      const vendor = b.vendor_id ? this.vendor(b.vendor_id).name : null;
      const j = this.gl.autoPost(
        b.branch_id,
        b.bill_date,
        'expense',
        `Bill ${b.number}${vendor ? ' · ' + vendor : ''}`,
        [
          ...b.lines.map(
            (l) =>
              [l.account_id, l.amount_minor, 0, l.description] as [
                string,
                number,
                number,
                string | null,
              ],
          ),
          ['ac-2300', 0, b.total_minor, vendor],
        ],
        b.id,
      );
      Object.assign(b, {
        status: 'approved',
        decided_by_name: ME,
        decided_at: now(),
        journal_entry_id: j.id,
        journal_number: j.number,
      });
    } else {
      if (b.status !== 'approved') throw bad('voided');
      if (b.paid_minor > 0) throw fail(409, 'bill_paid', 'Void the bill’s payments first.');
      if (b.journal_entry_id) this.gl.autoReverse(b.journal_entry_id, `Void of bill ${b.number}`);
      b.status = 'void';
      b.voided_at = now();
    }
    return this.full(b);
  }

  pay(id: string, input: BillPaymentInput): Bill {
    const b = this.stored(id);
    if (b.status !== 'approved')
      throw fail(409, 'invalid_status', `A ${b.status} bill can't be paid.`);
    const due = b.total_minor - b.paid_minor;
    if (input.amount_minor <= 0) throw invalid('amount_minor', 'Enter an amount above zero.');
    if (input.amount_minor > due) throw invalid('amount_minor', 'That’s more than is still due.');
    const money = this.money(input.money_account_id);
    const pid = nid('bp');
    const j = this.gl.autoPost(
      b.branch_id,
      input.paid_on,
      'expense',
      `Payment for bill ${b.number}`,
      [
        ['ac-2300', input.amount_minor, 0],
        [money.id, 0, input.amount_minor],
      ],
      pid,
    );
    b.payments.push({
      id: pid,
      paid_on: input.paid_on,
      amount_minor: input.amount_minor,
      reference: opt(input.reference),
      status: 'posted',
      money_account_id: money.id,
      journal_id: j.id,
      created_at: now(),
    });
    b.paid_minor += input.amount_minor;
    return this.full(b);
  }

  voidPayment(billId: string, paymentId: string): Bill {
    const b = this.stored(billId);
    const p = b.payments.find((x) => x.id === paymentId);
    if (!p) throw fail(404, 'not_found', 'Payment not found.');
    if (p.status !== 'posted') throw fail(409, 'invalid_status', 'This payment is already void.');
    this.gl.autoReverse(p.journal_id, `Void of payment for bill ${b.number}`);
    p.status = 'void';
    b.paid_minor -= p.amount_minor;
    return this.full(b);
  }

  // ---- other income ----

  listIncome(f: IncomeFilter): ListResponse<Income> {
    const q = f.q?.trim().toLowerCase();
    const rows = this.incomes
      .map((r) => this.toIncome(r))
      .filter(
        (r) =>
          (!f.branch_id || r.branch_id === f.branch_id) &&
          (!f.account_id || r.income_account_id === f.account_id) &&
          (!f.from || r.received_on >= f.from) &&
          (!f.to || r.received_on <= f.to) &&
          (!q ||
            [r.number, r.received_from, r.memo].some((s) => (s ?? '').toLowerCase().includes(q))),
      )
      .sort((a, b) => b.received_on.localeCompare(a.received_on) || b.id.localeCompare(a.id));
    const limit = f.limit ?? 25;
    const offset = Number(f.cursor ?? 0);
    const more = rows.length > offset + limit;
    return {
      data: rows.slice(offset, offset + limit),
      meta: { has_more: more, next_cursor: more ? String(offset + limit) : undefined, limit },
    };
  }

  createIncome(input: IncomeInput): Income {
    const acc = this.gl.rawAccount(input.income_account_id);
    if (acc.type !== 'income' || acc.is_group)
      throw invalid('income_account_id', 'Choose an income account (not a group).');
    if (!acc.is_active) throw invalid('income_account_id', `${acc.name} is inactive.`);
    if (input.amount_minor <= 0) throw invalid('amount_minor', 'Enter an amount above zero.');
    const money = this.money(input.money_account_id);
    const id = nid('in');
    const number = this.next('income', input.branch_id);
    const from = opt(input.received_from);
    const j = this.gl.autoPost(
      input.branch_id,
      input.received_on,
      'income',
      opt(input.memo) ?? `Income ${number}${from ? ' · ' + from : ''}`,
      [
        [money.id, input.amount_minor, 0],
        [acc.id, 0, input.amount_minor],
      ],
      id,
    );
    const r: StoredIncome = {
      id,
      number,
      received_on: input.received_on,
      branch_id: input.branch_id,
      income_account_id: acc.id,
      money_account_id: money.id,
      amount_minor: input.amount_minor,
      received_from: from,
      reference: opt(input.reference),
      memo: opt(input.memo),
      status: 'posted',
      journal_id: j.id,
      created_at: now(),
    };
    this.incomes.push(r);
    return this.toIncome(r);
  }

  voidIncome(id: string): Income {
    const r = this.incomes.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Income receipt not found.');
    if (r.status !== 'posted') throw fail(409, 'invalid_status', 'This receipt is already void.');
    this.gl.autoReverse(r.journal_id, `Void of income ${r.number}`);
    r.status = 'void';
    return this.toIncome(r);
  }

  // ---- helpers ----

  private next(kind: 'bill' | 'income', branch: string): string {
    const key = kind + branch;
    this.numbers[key] = (this.numbers[key] ?? 0) + 1;
    return `${kind === 'bill' ? 'BIL-' : 'INC-'}${PREFIX[branch] ?? ''}${String(this.numbers[key]).padStart(5, '0')}`;
  }

  private fields(input: BillInput) {
    return {
      branch_id: input.branch_id,
      vendor_id: input.vendor_id || null,
      bill_date: input.bill_date,
      due_date: input.due_date || null,
      reference: opt(input.reference),
      memo: opt(input.memo),
      lines: input.lines.map((l) => ({
        account_id: l.account_id,
        description: opt(l.description),
        amount_minor: l.amount_minor,
      })),
      total_minor: input.lines.reduce((a, l) => a + l.amount_minor, 0),
      status: (input.submit ? 'pending' : 'draft') as 'pending' | 'draft',
      submitted_at: input.submit ? now() : null,
    };
  }

  private checkBill(input: BillInput): void {
    if (!input.lines.length) throw invalid('lines', 'A bill needs at least one line.');
    if (input.due_date && input.due_date < input.bill_date)
      throw invalid('due_date', 'The due date can’t be before the bill date.');
    if (input.vendor_id) {
      const v = this.vendor(input.vendor_id);
      if (!v.is_active) throw invalid('vendor_id', `${v.name} is inactive.`);
    }
    input.lines.forEach((l, i) => {
      const field = `lines[${i}].account_id`;
      const a = this.gl.rawAccounts().find((x) => x.id === l.account_id);
      if (!a) throw invalid(field, 'Choose an account.');
      if (a.type !== 'expense' && a.type !== 'asset')
        throw invalid(field, 'Bills book to expense or asset accounts.');
      if (a.is_group) throw invalid(field, `${a.name} is a group; choose an account under it.`);
      if (a.money_kind)
        throw invalid(field, 'Pay from a bank or cash account with a payment, not a bill line.');
      if (!a.is_active) throw invalid(field, `${a.name} is inactive.`);
      if (l.amount_minor <= 0) throw invalid(`lines[${i}].amount_minor`, 'Enter an amount.');
    });
  }

  private money(id: string): RawAccount {
    const a = this.gl.rawAccounts().find((x) => x.id === id);
    if (!a?.money_kind) throw invalid('money_account_id', 'Choose a bank or cash account.');
    if (!a.is_active) throw invalid('money_account_id', `${a.name} is inactive.`);
    return a;
  }

  private vendor(id: string): Omit<Vendor, 'outstanding_minor'> {
    const v = this.vendors.find((x) => x.id === id);
    if (!v) throw invalid('vendor_id', 'Choose a vendor.');
    return v;
  }

  private stored(id: string): StoredBill {
    const b = this.bills.find((x) => x.id === id);
    if (!b) throw fail(404, 'not_found', 'Bill not found.');
    return b;
  }

  private toMoney(a: RawAccount, branch?: string): MoneyAccount {
    const bank = this.bank.get(a.id);
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      kind: a.money_kind!,
      bank_name: bank?.bank_name ?? null,
      account_number: bank?.account_number ?? null,
      is_active: a.is_active,
      built_in: !!a.system_key,
      balance_minor: this.gl.debitBalance(a.id, branch),
    };
  }

  private toVendor(v: Omit<Vendor, 'outstanding_minor'>): Vendor {
    const outstanding = this.bills
      .filter((b) => b.vendor_id === v.id && b.status === 'approved')
      .reduce((n, b) => n + b.total_minor - b.paid_minor, 0);
    return { ...v, outstanding_minor: outstanding };
  }

  private summary(b: StoredBill): BillSummary {
    return {
      id: b.id,
      number: b.number,
      bill_date: b.bill_date,
      due_date: b.due_date,
      branch_id: b.branch_id,
      branch_name: BRANCHES[b.branch_id] ?? b.branch_id,
      vendor_id: b.vendor_id,
      vendor_name: b.vendor_id ? this.vendor(b.vendor_id).name : null,
      reference: b.reference,
      memo: b.memo,
      total_minor: b.total_minor,
      paid_minor: b.paid_minor,
      due_minor: b.status === 'approved' ? b.total_minor - b.paid_minor : 0,
      status: b.status,
      created_at: b.created_at,
    };
  }

  private full(b: StoredBill): Bill {
    return {
      ...this.summary(b),
      lines: b.lines.map((l, i) => {
        const a = this.gl.rawAccount(l.account_id);
        return { ...l, line_no: i + 1, account_code: a.code, account_name: a.name };
      }),
      payments: b.payments.map(({ journal_id, ...p }) => ({
        ...p,
        money_account_name: this.gl.rawAccount(p.money_account_id).name,
        journal_number: this.gl.journal(journal_id).number,
      })),
      reject_reason: b.reject_reason,
      created_by_name: b.created_by_name,
      submitted_at: b.submitted_at,
      decided_by_name: b.decided_by_name,
      decided_at: b.decided_at,
      voided_at: b.voided_at,
      journal_entry_id: b.journal_entry_id,
      journal_number: b.journal_number,
    };
  }

  private toIncome(r: StoredIncome): Income {
    const { journal_id, ...rest } = r;
    const ia = this.gl.rawAccount(r.income_account_id);
    return {
      ...rest,
      branch_name: BRANCHES[r.branch_id] ?? r.branch_id,
      income_account_code: ia.code,
      income_account_name: ia.name,
      money_account_name: this.gl.rawAccount(r.money_account_id).name,
      journal_number: this.gl.journal(journal_id).number,
    };
  }
}
