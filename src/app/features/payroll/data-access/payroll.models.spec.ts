import { describe, expect, it } from 'vitest';
import {
  computeSalary,
  csvRows,
  isOneTime,
  kindOfCategory,
  parseAdjustmentRows,
  parseMajor,
  isBreakdown,
  percentLabel,
  percentOf,
  toBp,
  type SalaryComponent,
  type SalaryStructure,
} from './payroll.models';

const comp = (
  id: string,
  kind: 'earning' | 'deduction',
  calc: 'fixed' | 'percent_of_basic',
  rate: number | null = null,
  basic = false,
): SalaryComponent => ({
  id,
  name: id,
  code: id.toUpperCase(),
  kind,
  calc,
  rate_bp: rate,
  is_basic: basic,
  is_taxable: true,
  is_active: true,
  sort: 0,
});

const comps = [
  comp('basic', 'earning', 'fixed', null, true),
  comp('hra', 'earning', 'percent_of_basic', 4500),
  comp('med', 'earning', 'percent_of_basic', 1000),
  comp('conv', 'earning', 'fixed'),
  comp('eobi', 'deduction', 'fixed'),
];
const standard: SalaryStructure = {
  id: 's',
  name: 'Standard',
  description: null,
  is_active: true,
  employees: 0,
  lines: [
    { component_id: 'basic', amount_minor: null, rate_bp: null },
    { component_id: 'hra', amount_minor: null, rate_bp: null },
    { component_id: 'med', amount_minor: null, rate_bp: null },
    { component_id: 'conv', amount_minor: 300000, rate_bp: null },
    { component_id: 'eobi', amount_minor: 37000, rate_bp: null },
  ],
};

describe('payroll models', () => {
  it('formats and parses percentages in basis points', () => {
    expect(percentLabel(4500)).toBe('45%');
    expect(percentLabel(833)).toBe('8.33%');
    expect(percentLabel(1050)).toBe('10.5%');
    expect(toBp('8.33')).toBe(833);
    expect(toBp('45')).toBe(4500);
    expect(toBp('1.234')).toBeNull();
    expect(toBp('-1')).toBeNull();
  });

  it('rounds percentages half-up to the paisa', () => {
    expect(percentOf(1001, 833)).toBe(83); // 83.383
    expect(percentOf(1000, 4500)).toBe(450);
    expect(percentOf(1010, 50)).toBe(5); // 5.05
  });

  it('prices the standard structure like the API', () => {
    const b = computeSalary(comps, standard, { basic: 10000000 });
    if (!isBreakdown(b)) throw new Error(b.error);
    expect(b.gross_minor).toBe(15800000);
    expect(b.deductions_minor).toBe(37000);
    expect(b.net_minor).toBe(15763000);
    expect(b.lines.map((l) => l.code)).toEqual(['BASIC', 'HRA', 'MED', 'CONV', 'EOBI']);
  });

  it('uses rate overrides and per-person amounts', () => {
    const s = {
      ...standard,
      lines: standard.lines.map((l) => (l.component_id === 'hra' ? { ...l, rate_bp: 5000 } : l)),
    };
    const b = computeSalary(comps, s, { basic: 100000, conv: 0 });
    if (!isBreakdown(b)) throw new Error(b.error);
    expect(b.lines.find((l) => l.code === 'HRA')!.amount_minor).toBe(50000);
    expect(b.lines.find((l) => l.code === 'CONV')!.amount_minor).toBe(0);
  });

  it('reports missing basic, unknown amounts and negative net', () => {
    expect(computeSalary(comps, standard, {})).toEqual({ error: 'amount_required' });
    expect(computeSalary(comps, standard, { basic: 1, x: 5 })).toEqual({
      error: 'amount_not_in_structure',
    });
    expect(computeSalary(comps, standard, { basic: 1000, conv: 0 })).toEqual({
      error: 'negative_net',
    });
  });
});

describe('one-time pay (P1)', () => {
  const staff = [{ id: 'e1', name: 'Ali Khan', code: 'EMP-001' }];

  it('parses amounts and kinds', () => {
    expect(parseMajor('5,000')).toBe(500000);
    expect(parseMajor('1250.5')).toBe(125050);
    expect(parseMajor('0')).toBeNull();
    expect(parseMajor('abc')).toBeNull();
    expect(kindOfCategory('overtime')).toBe('earning');
    expect(kindOfCategory('fine')).toBe('deduction');
    expect(kindOfCategory('other')).toBe('');
    expect(isOneTime({ code: 'OT_E_BONUS' })).toBe(true);
    expect(isOneTime({ code: 'BASIC' })).toBe(false);
  });

  it('splits CSV with quotes and semicolons', () => {
    expect(csvRows('a,"b, c",d\r\n1,2,3')).toEqual([
      ['a', 'b, c', 'd'],
      ['1', '2', '3'],
    ]);
    expect(csvRows('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('reads a sheet like the API does', () => {
    const out = parseAdjustmentRows(
      csvRows(
        'Employee Code,Type,Category,Amount,Taxable\nemp-001,,Bonus,"5,000",yes\nEMP-001,deduction,other,10,\nEMP-001,,other,1,\nEMP-404,,bonus,1,\nEMP-001,,bonus,1,maybe',
      ),
      staff,
    );
    expect(out.records.map((r) => [r.kind, r.category, r.amount_minor, r.is_taxable])).toEqual([
      ['earning', 'bonus', 500000, true],
      ['deduction', 'other', 1000, false],
    ]);
    expect(out.problems.map((p) => p.row)).toEqual([4, 5, 6]);
    expect(parseAdjustmentRows([['name', 'amount']], staff).problems[0].row).toBe(1);
    expect(
      parseAdjustmentRows(
        [
          ['code', 'amount'],
          ['x', '1'],
        ],
        staff,
      ).problems[0].message,
    ).toContain('header');
  });
});
