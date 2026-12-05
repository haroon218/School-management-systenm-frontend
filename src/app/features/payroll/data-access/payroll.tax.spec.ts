import { describe, expect, it } from 'vitest';
import {
  annualTax,
  fiscalYearLabel,
  fiscalYearOf,
  instalments,
  monthlyTax,
  slabProblem,
  type TaxSlab,
} from './payroll.models';

const s = (from: number, to: number | null, fixed = 0, rate = 0): TaxSlab => ({
  from_minor: from,
  to_minor: to,
  fixed_minor: fixed,
  rate_bp: rate,
});
const slabs = [
  s(0, 600_000_00),
  s(600_000_00, 1_200_000_00, 0, 500),
  s(1_200_000_00, 2_200_000_00, 30_000_00, 1500),
  s(2_200_000_00, null, 180_000_00, 2500),
];

describe('tax maths (mirrors the API, D051)', () => {
  it('charges fixed + rate over the band start', () => {
    expect(annualTax(slabs, 0)).toBe(0);
    expect(annualTax(slabs, 500_000_00)).toBe(0);
    expect(annualTax(slabs, 900_000_00)).toBe(15_000_00);
    expect(annualTax(slabs, 1_800_000_00)).toBe(120_000_00);
    expect(annualTax(slabs, 3_000_000_00)).toBe(380_000_00);
    expect(annualTax([], 3_000_000_00)).toBe(0);
  });

  it('withholds a twelfth of the annualised tax', () => {
    expect(monthlyTax(slabs, 150_000_00)).toBe(10_000_00);
    expect(monthlyTax(slabs, 148_000_00)).toBe(9_700_00);
  });

  it('validates the table shape', () => {
    expect(slabProblem(slabs)).toBeNull();
    expect(slabProblem([])).toBeNull();
    expect(slabProblem([s(1, null)])?.index).toBe(0);
    expect(slabProblem([s(0, 10), s(11, null)])?.message).toContain('previous one ends');
    expect(slabProblem([s(0, null), s(10, null)])?.message).toContain('open-ended');
    expect(slabProblem([s(0, 10)])?.message).toContain('last slab');
    expect(slabProblem([s(0, null, 0, 10001)])?.message).toContain('100 %');
  });

  it('works out tax years and instalments', () => {
    expect(fiscalYearOf('2026-06-30', 7)).toBe(2025);
    expect(fiscalYearOf('2026-07-01', 7)).toBe(2026);
    expect(fiscalYearLabel(2026, 7)).toBe('2026–27');
    expect(fiscalYearLabel(2026, 1)).toBe('2026');
    expect(instalments(25_000_00, 10_000_00)).toBe(3);
    expect(instalments(5_000_00, 5_000_00)).toBe(1);
  });
});
