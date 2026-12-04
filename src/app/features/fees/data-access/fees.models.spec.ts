import {
  checkPlan,
  discountValue,
  evenPercents,
  type FeeLine,
  mergeLines,
  normCategory,
  okPercent,
  ordinal,
  splitInstallments,
  timesPerYear,
} from './fees.models';

describe('fees models', () => {
  it('counts charges per year', () => {
    expect(timesPerYear('monthly')).toBe(12);
    expect(timesPerYear('monthly', [4, 5, 6])).toBe(3);
    expect(timesPerYear('quarterly')).toBe(4);
    expect(timesPerYear('term', [], 3)).toBe(3);
    expect(timesPerYear('term', [], 0)).toBe(1);
    expect(timesPerYear('yearly')).toBe(1);
    expect(timesPerYear('one_time')).toBe(1);
  });

  it('splits installments like the backend: floors, remainder last', () => {
    expect(splitInstallments(100001, [25, 25, 25, 25])).toEqual([25000, 25000, 25000, 25001]);
    expect(splitInstallments(1000, [33.33, 33.33, 33.34])).toEqual([333, 333, 334]);
    const parts = splitInstallments(98765, [10, 20, 30, 40]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(98765);
    expect(splitInstallments(500, [])).toEqual([]);
  });

  it('splits percents evenly to 100', () => {
    expect(evenPercents(4)).toEqual([25, 25, 25, 25]);
    expect(evenPercents(3)).toEqual([33.33, 33.33, 33.34]);
    expect(evenPercents(12).reduce((a, b) => a + Math.round(b * 100), 0)).toBe(10000);
  });

  it('validates plan rows', () => {
    const row = (label: string, due_date: string, percent: number | null) => ({
      label,
      due_date,
      percent,
    });
    expect(checkPlan([])).toMatch(/at least one/);
    expect(checkPlan([row('', '2026-04-10', 100)])).toMatch(/label/);
    expect(checkPlan([row('Q1', '', 100)])).toMatch(/due date/);
    expect(checkPlan([row('Q1', '2026-04-10', 33.333)])).toMatch(/2 decimals/);
    expect(checkPlan([row('A', '2026-06-10', 50), row('B', '2026-04-10', 50)])).toMatch(
      /increasing/,
    );
    expect(checkPlan([row('A', '2026-04-10', 50), row('B', '2026-06-10', 40)])).toMatch(/90%/);
    const year = { start_date: '2026-04-01', end_date: '2027-03-31' };
    expect(checkPlan([row('A', '2026-03-10', 100)], year)).toMatch(/inside/);
    expect(
      checkPlan(
        [
          row('A', '2026-04-10', 33.33),
          row('B', '2026-08-10', 33.33),
          row('C', '2026-12-10', 33.34),
        ],
        year,
      ),
    ).toBeNull();
  });

  it('merges matrix edits into lines, keeping frequency and months', () => {
    const line = (head: string, amount: number): FeeLine => ({
      id: 'l-' + head,
      fee_head_id: head,
      fee_head_name: head,
      fee_head_code: head,
      amount_minor: amount,
      frequency: 'monthly',
      applicable_months: [4, 5],
      due_day: 10,
      annual_minor: amount * 2,
    });
    const out = mergeLines([line('h1', 100), line('h2', 200)], { h1: 150, h2: null, h3: 50 });
    expect(out).toEqual([
      {
        fee_head_id: 'h1',
        amount_minor: 150,
        frequency: 'monthly',
        applicable_months: [4, 5],
        due_day: 10,
      },
      { fee_head_id: 'h3', amount_minor: 50 },
    ]);
    expect(mergeLines([line('h1', 100)], {})).toHaveLength(1);
  });

  it('labels discount values', () => {
    const money = (m: number) => `Rs ${m / 100}`;
    expect(
      discountValue(
        { kind: 'percentage', percent: 10, amount_minor: null, rule: 'manual', rule_config: {} },
        money,
      ),
    ).toBe('10%');
    expect(
      discountValue(
        { kind: 'fixed', percent: null, amount_minor: 50000, rule: 'manual', rule_config: {} },
        money,
      ),
    ).toBe('Rs 500');
    expect(
      discountValue(
        {
          kind: 'percentage',
          percent: null,
          amount_minor: null,
          rule: 'sibling',
          rule_config: { '3': 15, '2': 10 },
        },
        money,
      ),
    ).toBe('2nd child 10% · 3rd child 15%');
  });

  it('formats small helpers', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
    ]);
    expect(normCategory('  Staff Child ')).toBe('staff_child');
    expect(normCategory('--')).toBe('');
    expect(okPercent('10')).toBe(true);
    expect(okPercent('12.5')).toBe(true);
    expect(okPercent('100')).toBe(true);
    expect(okPercent('0')).toBe(false);
    expect(okPercent('100.01')).toBe(false);
    expect(okPercent('1.234')).toBe(false);
    expect(okPercent('abc')).toBe(false);
  });
});
