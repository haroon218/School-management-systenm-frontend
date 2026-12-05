import { describe, expect, it } from 'vitest';
import { AccountsDemoBackend } from './accounts.demo';

const lines = (debit: string, credit: string, amt: number) => [
  { account_id: debit, debit_minor: amt, credit_minor: 0 },
  { account_id: credit, debit_minor: 0, credit_minor: amt },
];

describe('AccountsDemoBackend', () => {
  it('seeds a balanced ledger with rolled-up balances', () => {
    const d = new AccountsDemoBackend();
    const chart = d.chart({});
    const assets = chart.find((a) => a.code === '1000')!;
    const cashAndBank = chart.find((a) => a.code === '1100')!;
    expect(assets.depth).toBe(0);
    expect(cashAndBank.depth).toBe(1);
    expect(assets.balance_minor).toBeGreaterThan(0);
    const liab = chart.find((a) => a.code === '2000')!.balance_minor;
    const equity = chart.find((a) => a.code === '3000')!.balance_minor;
    const income = chart.find((a) => a.code === '4000')!.balance_minor;
    const expense = chart.find((a) => a.code === '5000')!.balance_minor;
    expect(assets.balance_minor).toBe(liab + equity + income - expense);
    expect(d.trialBalance({}).balanced).toBe(true);
    expect(d.journals({ status: 'pending' }).data).toHaveLength(1);
  });

  it('runs a voucher through approval and reversal', () => {
    const d = new AccountsDemoBackend();
    const draft = d.saveVoucher(null, {
      branch_id: 'b-main',
      date: d.today,
      lines: lines('ac-1110', 'ac-4300', 50000),
    });
    expect(draft.status).toBe('draft');
    expect(() => d.act(draft.id, 'approve')).toThrow();
    d.act(draft.id, 'submit');
    const posted = d.act(draft.id, 'approve');
    expect(posted.number).toMatch(/^VCH-\d{5}$/);
    expect(() => d.deleteVoucher(posted.id)).toThrow();
    const before = d.ledger('ac-1110', {}).closing_minor;
    const rev = d.reverse(posted.id, {});
    expect(rev.reversal_of?.id).toBe(posted.id);
    expect(d.journal(posted.id).status).toBe('reversed');
    expect(d.ledger('ac-1110', {}).closing_minor).toBe(before - 50000);
    expect(() =>
      d.saveVoucher(null, {
        branch_id: 'b-main',
        date: d.today,
        lines: lines('ac-1100', 'ac-4300', 1),
      }),
    ).toThrow();
  });

  it('locks months and refuses postings into them', () => {
    const d = new AccountsDemoBackend();
    const cur = d.fiscalYears().find((y) => y.is_current)!;
    const firstEnd = d.ledger('ac-1110', {}).from.slice(0, 7);
    expect(firstEnd).toBe(cur.start_date.slice(0, 7));
    const end = new Date(Date.UTC(+cur.start_date.slice(0, 4), +cur.start_date.slice(5, 7), 0))
      .toISOString()
      .slice(0, 10);
    expect(() => d.lock(cur.id, cur.start_date)).toThrow();
    const pending = d.journals({ status: 'pending' }).data[0];
    const draft = d.journals({ status: 'draft' }).data[0];
    if (pending.date <= end) d.act(pending.id, 'reject', 'No');
    if (draft.date <= end) d.deleteVoucher(draft.id);
    expect(d.lock(cur.id, end).locked_through).toBe(end);
    expect(() =>
      d.saveVoucher(null, {
        branch_id: 'b-main',
        date: cur.start_date,
        lines: lines('ac-1110', 'ac-4300', 1),
      }),
    ).toThrow();
    expect(d.lock(cur.id, null).locked_through).toBeNull();
  });

  it('closes last year into retained earnings', () => {
    const d = new AccountsDemoBackend();
    const prev = d.fiscalYears().find((y) => !y.is_current)!;
    expect(() => d.close(d.fiscalYears()[0].id)).toThrow();
    expect(d.close(prev.id).status).toBe('closed');
    const closing = d.journals({ source_type: 'closing' }).data;
    expect(closing).toHaveLength(1);
    const retained = d.chart({ as_of: prev.end_date }).find((a) => a.code === '3200')!;
    expect(retained.balance_minor).toBe(1800000000 - 1350000000);
    expect(d.chart({ as_of: prev.end_date }).find((a) => a.code === '4000')!.balance_minor).toBe(0);
  });
});
