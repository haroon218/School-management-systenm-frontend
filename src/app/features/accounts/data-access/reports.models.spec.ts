import { describe, expect, it } from 'vitest';
import type { Account } from './accounts.models';
import { budgetAccountOptions, checkBudget, reconSums, varianceTone } from './reports.models';

describe('reports models', () => {
  it('checks budget lines, ignoring blank rows', () => {
    const ok = checkBudget([
      { account_id: 'a', amount: '1,000.50' },
      { account_id: '', amount: '' },
      { account_id: 'b', amount: '0' },
    ]);
    expect(ok.error).toBeNull();
    expect(ok.total).toBe(100050);
    expect(ok.lines).toEqual([
      { account_id: 'a', amount_minor: 100050 },
      { account_id: 'b', amount_minor: 0 },
    ]);

    const bad = checkBudget([
      { account_id: 'a', amount: '10' },
      { account_id: 'a', amount: '5' },
      { account_id: '', amount: '3' },
      { account_id: 'c', amount: 'x' },
    ]);
    expect(bad.error).toBe('Fix the highlighted lines.');
    expect(bad.lineErrors).toEqual([
      null,
      'This account is already in the budget.',
      'Choose an account.',
      'Enter an amount of zero or more.',
    ]);
    expect(checkBudget([{ account_id: '', amount: '' }]).error).toBe('Add at least one line.');
  });

  it('offers income then expense posting accounts', () => {
    const acc = (id: string, type: Account['type'], extra: Partial<Account> = {}) =>
      ({ id, code: id, name: id, type, is_group: false, is_active: true, ...extra }) as Account;
    const opts = budgetAccountOptions(
      [
        acc('5100', 'expense'),
        acc('4100', 'income'),
        acc('1000', 'asset'),
        acc('5000', 'expense', { is_group: true }),
        acc('5900', 'expense', { is_active: false }),
        acc('5800', 'expense', { is_active: false }),
      ],
      ['5800'],
    );
    expect(opts.map((o) => o.value)).toEqual(['4100', '5100', '5800']);
  });

  it('tones variance and sums cleared lines', () => {
    expect(varianceTone(5)).toBe('success');
    expect(varianceTone(-5)).toBe('danger');
    expect(varianceTone(0)).toBe('neutral');
    expect(
      reconSums(1000, 1300, [
        { debit_minor: 500, credit_minor: 0, cleared: true },
        { debit_minor: 0, credit_minor: 200, cleared: true },
        { debit_minor: 999, credit_minor: 0, cleared: false },
      ]),
    ).toEqual({ cleared_balance_minor: 1300, difference_minor: 0, cleared: 2 });
  });
});
