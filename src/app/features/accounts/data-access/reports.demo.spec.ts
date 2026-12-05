import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountsDemoBackend } from './accounts.demo';
import { ExpensesDemoBackend } from './expenses.demo';
import { ReportsDemoBackend } from './reports.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};

describe('ReportsDemoBackend', () => {
  let gl: AccountsDemoBackend;
  let d: ReportsDemoBackend;
  beforeEach(() => {
    gl = new AccountsDemoBackend();
    new ExpensesDemoBackend(gl);
    d = new ReportsDemoBackend(gl);
  });

  it('builds statements that agree with each other', () => {
    const pl = d.profitLoss({});
    expect(pl.net_minor).toBe(pl.income.total_minor - pl.expenses.total_minor);
    expect(pl.income.rows.length).toBeGreaterThan(0);

    const bs = d.balanceSheet({});
    expect(bs.balanced).toBe(true);
    expect(bs.assets.total_minor).toBe(bs.liabilities_and_equity_minor);

    const cf = d.cashFlow({});
    expect(cf.closing_minor).toBe(cf.opening_minor + cf.inflow_minor - cf.outflow_minor);

    const db = d.dayBook({});
    expect(db.debit_minor).toBe(db.credit_minor);
    expect(db.entries.length).toBeGreaterThan(0);
  });

  it('saves budgets with the API rules and reports variance', () => {
    const [seed] = d.listBudgets();
    expect(seed.name).toBe('Annual running costs');
    expect(
      code(() =>
        d.saveBudget(null, {
          fiscal_year_id: seed.fiscal_year_id,
          name: 'annual running costs',
          lines: [],
        }),
      ),
    ).toBe('budget_exists');
    expect(
      code(() =>
        d.saveBudget(null, {
          fiscal_year_id: seed.fiscal_year_id,
          name: 'Assets',
          lines: [{ account_id: 'ac-1100', amount_minor: 1 }],
        }),
      ),
    ).toBe('validation_failed');

    const v = d.variance(seed.id);
    const salaries = v.rows.find((r) => r.account_id === 'ac-5100')!;
    expect(salaries.variance_minor).toBe(salaries.budget_to_date_minor - salaries.actual_minor);
    const fees = v.rows.find((r) => r.account_id === 'ac-4100')!;
    expect(fees.variance_minor).toBe(fees.actual_minor - fees.budget_to_date_minor);
    expect(v.expenses.budget_minor).toBe(1400000000 + 48000000 + 20000000 + 12000000);

    d.deleteBudget(seed.id);
    expect(d.listBudgets()).toEqual([]);
  });

  it('reconciles a bank account until the difference is zero', () => {
    const bank = gl.rawAccounts().find((a) => a.money_kind === 'bank')!;
    let r = d.startRecon({
      account_id: bank.id,
      statement_date: gl.today,
      statement_balance_minor: 0,
    });
    expect(r.status).toBe('open');
    expect(
      code(() =>
        d.startRecon({ account_id: bank.id, statement_date: gl.today, statement_balance_minor: 0 }),
      ),
    ).toBe('reconciliation_open');

    r = d.tick(r.id, { clear: r.lines.map((l) => l.id) });
    expect(r.lines.every((l) => l.cleared)).toBe(true);
    expect(code(() => d.completeRecon(r.id))).toBe(
      r.difference_minor ? 'not_balanced' : 'no error',
    );
    if (r.status !== 'completed') {
      r = d.updateRecon(r.id, {
        statement_date: r.statement_date,
        statement_balance_minor: r.cleared_balance_minor,
      });
      expect(r.difference_minor).toBe(0);
      r = d.completeRecon(r.id);
    }
    expect(d.recon(r.id).status).toBe('completed');
    expect(d.listRecons({ account_id: bank.id })[0].cleared_count).toBe(r.lines.length);
  });
});
