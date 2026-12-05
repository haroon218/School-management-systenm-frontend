import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountsDemoBackend } from './accounts.demo';
import { ExpensesDemoBackend } from './expenses.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};

describe('ExpensesDemoBackend', () => {
  let gl: AccountsDemoBackend;
  let d: ExpensesDemoBackend;
  beforeEach(() => {
    gl = new AccountsDemoBackend();
    d = new ExpensesDemoBackend(gl);
  });

  it('seeds bills, vendors and money accounts', () => {
    expect(d.moneyAccounts().map((m) => m.kind)).toEqual(['cash', 'bank']);
    expect(d.listBills({}).data.length).toBe(4);
    expect(d.listBills({ unpaid: true }).data.length).toBe(1);
    expect(d.listVendors().find((v) => v.name === 'Fixit Builders')?.outstanding_minor).toBe(
      8000000,
    );
  });

  it('takes a bill through approval, payment and voids, posting to the ledger', () => {
    const cash = d.moneyAccounts().find((m) => m.kind === 'cash')!;
    const before = cash.balance_minor;
    let b = d.createBill({
      branch_id: 'b-main',
      bill_date: gl.today,
      lines: [{ account_id: 'ac-5600', amount_minor: 10000 }],
    });
    expect(b.status).toBe('draft');
    expect(b.number).toMatch(/^BIL-/);
    expect(
      code(() => d.pay(b.id, { money_account_id: cash.id, paid_on: gl.today, amount_minor: 1 })),
    ).toBe('invalid_status');
    b = d.act(b.id, 'submit');
    b = d.act(b.id, 'approve');
    expect(b.journal_number).toMatch(/^VCH-/);
    expect(b.due_minor).toBe(10000);
    expect(
      code(() =>
        d.pay(b.id, { money_account_id: cash.id, paid_on: gl.today, amount_minor: 10001 }),
      ),
    ).toBe('validation_failed');
    b = d.pay(b.id, { money_account_id: cash.id, paid_on: gl.today, amount_minor: 10000 });
    expect(b.due_minor).toBe(0);
    expect(d.moneyAccounts().find((m) => m.id === cash.id)!.balance_minor).toBe(before - 10000);
    expect(code(() => d.act(b.id, 'void'))).toBe('bill_paid');
    b = d.voidPayment(b.id, b.payments[0].id);
    expect(b.due_minor).toBe(10000);
    expect(d.moneyAccounts().find((m) => m.id === cash.id)!.balance_minor).toBe(before);
    b = d.act(b.id, 'void');
    expect(b.status).toBe('void');
    const transport = gl.chart({}).find((a) => a.code === '5600')!;
    expect(transport.balance_minor).toBe(0);
  });

  it('refuses bill lines on income or money accounts', () => {
    const bill = (account_id: string) => () =>
      d.createBill({
        branch_id: 'b-main',
        bill_date: gl.today,
        lines: [{ account_id, amount_minor: 5 }],
      });
    expect(code(bill('ac-4300'))).toBe('validation_failed');
    expect(code(bill('ac-1110'))).toBe('validation_failed');
  });

  it('records and voids other income', () => {
    const r = d.createIncome({
      branch_id: 'b-main',
      received_on: gl.today,
      income_account_id: 'ac-4300',
      money_account_id: 'ac-1120',
      amount_minor: 2500,
    });
    expect(r.number).toMatch(/^INC-/);
    expect(r.journal_number).toMatch(/^VCH-/);
    expect(d.voidIncome(r.id).status).toBe('void');
    expect(code(() => d.voidIncome(r.id))).toBe('invalid_status');
  });

  it('adds a bank account with the next code and refuses duplicate vendors', () => {
    const m = d.saveMoneyAccount(null, { name: 'HBL', kind: 'bank', bank_name: 'HBL' });
    expect(m.code).toBe('1130');
    expect(
      code(() => d.saveMoneyAccount('ac-1110', { name: 'Cash', kind: 'cash', is_active: false })),
    ).toBe('system_account');
    expect(code(() => d.saveVendor(null, { name: 'paramount stationers' }))).toBe('vendor_exists');
  });
});
