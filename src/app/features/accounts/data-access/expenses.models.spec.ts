import { describe, expect, it } from 'vitest';
import { billState, checkBill, isOverdue, toBillLines } from './expenses.models';

describe('expenses models', () => {
  it('checks bill lines', () => {
    expect(checkBill([]).error).toContain('at least one line');
    const bad = checkBill([
      { account_id: 'a', description: '', amount: '12.345' },
      { account_id: '', description: '', amount: '10' },
      { account_id: 'a', description: '', amount: '0' },
    ]);
    expect(Object.keys(bad.lineErrors)).toEqual(['0', '1', '2']);
    expect(bad.error).toBe('Fix the highlighted lines.');
    const ok = checkBill([
      { account_id: 'a', description: '', amount: '1,250.50' },
      { account_id: 'b', description: 'x', amount: '100' },
    ]);
    expect(ok.error).toBeNull();
    expect(ok.total).toBe(135050);
  });

  it('converts lines to input', () => {
    expect(toBillLines([{ account_id: 'a', description: ' Paper ', amount: '5' }])).toEqual([
      { account_id: 'a', amount_minor: 500, description: 'Paper' },
    ]);
  });

  it('labels approved bills by what is paid', () => {
    expect(billState({ status: 'approved', paid_minor: 0, total_minor: 10 }).label).toBe('Unpaid');
    expect(billState({ status: 'approved', paid_minor: 5, total_minor: 10 }).label).toBe(
      'Part paid',
    );
    expect(billState({ status: 'approved', paid_minor: 10, total_minor: 10 }).label).toBe('Paid');
    expect(billState({ status: 'pending', paid_minor: 0, total_minor: 10 }).label).toBe(
      'Awaiting approval',
    );
  });

  it('flags overdue bills', () => {
    expect(isOverdue({ due_date: '2026-01-01', due_minor: 5 }, '2026-01-02')).toBe(true);
    expect(isOverdue({ due_date: '2026-01-01', due_minor: 0 }, '2026-01-02')).toBe(false);
    expect(isOverdue({ due_date: null, due_minor: 5 }, '2026-01-02')).toBe(false);
  });
});
