import { describe, expect, it } from 'vitest';
import {
  checkVoucher,
  fiscalYearFor,
  isMonthEnd,
  monthEnd,
  monthEnds,
  sideOf,
  toLineInputs,
  type DraftLine,
} from './accounts.models';

const line = (account_id: string, debit = '', credit = ''): DraftLine => ({
  account_id,
  debit,
  credit,
  memo: '',
});

describe('accounts models', () => {
  it('checks a voucher like the API', () => {
    expect(checkVoucher([line('a', '100')]).error).toBe('A voucher needs at least two lines.');
    const unbalanced = checkVoucher([line('a', '1,000'), line('b', '', '999.50')]);
    expect(unbalanced.error).toBe('Debits and credits must be equal.');
    expect(unbalanced.difference).toBe(50);
    const both = checkVoucher([line('a', '10', '10'), line('b', '', '10'), line('', '5')]);
    expect(both.lineErrors).toEqual({
      0: 'Enter either a debit or a credit.',
      2: 'Choose an account.',
    });
    expect(checkVoucher([line('a', '12x'), line('b', '', '1')]).lineErrors[0]).toContain('amount');
    const ok = checkVoucher([line('a', '1,250.5'), line('b', '', '1000'), line('c', '', '250.50')]);
    expect(ok.error).toBeNull();
    expect(ok.debit).toBe(125050);
    expect(toLineInputs([line('a', '1,250.5'), line('b', '', '3')])).toEqual([
      { account_id: 'a', debit_minor: 125050, credit_minor: 0, memo: undefined },
      { account_id: 'b', debit_minor: 0, credit_minor: 300, memo: undefined },
    ]);
  });

  it('works out months and fiscal years', () => {
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
    expect(isMonthEnd('2026-06-30')).toBe(true);
    expect(isMonthEnd('2026-06-29')).toBe(false);
    expect(monthEnds('2026-11-01', '2027-02-28')).toEqual([
      '2026-11-30',
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
    ]);
    expect(fiscalYearFor('2026-12-05', 7)).toEqual({
      start: '2026-07-01',
      end: '2027-06-30',
      name: 'FY 2026–27',
    });
    expect(fiscalYearFor('2027-03-01', 7).start).toBe('2026-07-01');
    expect(fiscalYearFor('2027-03-01', 1)).toEqual({
      start: '2027-01-01',
      end: '2027-12-31',
      name: 'FY 2027',
    });
  });

  it('labels balance sides', () => {
    expect(sideOf(500, 'asset')).toBe('Dr');
    expect(sideOf(-500, 'asset')).toBe('Cr');
    expect(sideOf(500, 'income')).toBe('Cr');
    expect(sideOf(0, 'income')).toBe('');
  });
});
