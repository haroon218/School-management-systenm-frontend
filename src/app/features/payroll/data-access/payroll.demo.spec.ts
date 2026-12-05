import { describe, expect, it } from 'vitest';
import { PayrollDemoBackend } from './payroll.demo';
import { fiscalYearOf } from './payroll.models';

describe('PayrollDemoBackend', () => {
  it('lists staff with and without a salary', () => {
    const d = new PayrollDemoBackend();
    const reg = d.register({});
    expect(reg.totals.employees).toBe(14);
    expect(reg.totals.missing).toBe(2);
    expect(d.register({ missing: true }).rows.map((r) => r.full_name)).toEqual([
      'Imtiaz Ali',
      'Sadia Parveen',
    ]);
  });

  it('adds revisions in date order and deletes only the latest', () => {
    const d = new PayrollDemoBackend();
    const first = d.revise('emp-14', {
      structure_id: 'ps-standard',
      effective_from: '2024-01-01',
      amounts: { 'pc-basic': 6000000 },
    });
    expect(first.history[0].net_minor).toBe(9563000);
    expect(() =>
      d.revise('emp-14', {
        structure_id: 'ps-standard',
        effective_from: '2024-01-01',
        amounts: { 'pc-basic': 6600000 },
      }),
    ).toThrow();
    const two = d.revise('emp-14', {
      structure_id: 'ps-standard',
      effective_from: '2024-07-01',
      amounts: { 'pc-basic': 6600000 },
    });
    expect(two.history[1].effective_to).toBe('2024-06-30');
    expect(() => d.deleteRevision('emp-14', two.history[1].id)).toThrow();
    const back = d.deleteRevision('emp-14', two.history[0].id);
    expect(back.history).toHaveLength(1);
    expect(back.history[0].effective_to).toBeNull();
    expect(back.current?.id).toBe(first.history[0].id);
  });

  it('keeps a used component’s calculation', () => {
    const d = new PayrollDemoBackend();
    const med = d.listComponents().find((c) => c.code === 'MED')!;
    expect(() => d.saveComponent(med.id, { ...med, rate_bp: undefined, calc: 'fixed' })).toThrow();
  });
});

describe('PayrollDemoBackend runs', () => {
  const thisMonth = new Date().toISOString().slice(0, 7);

  it('seeds two paid months and the principal’s payslips', () => {
    const d = new PayrollDemoBackend();
    const runs = [
      ...d.listRuns(new Date().getFullYear()),
      ...d.listRuns(new Date().getFullYear() - 1),
    ];
    expect(runs.map((r) => r.status).sort()).toEqual(['locked', 'paid']);
    expect(d.myPayslips()).toHaveLength(2);
  });

  it('computes, approves, pays and refuses a second run for the month', () => {
    const d = new PayrollDemoBackend();
    const run = d.createRun('b-main', thisMonth);
    expect(run.employees).toBe(12);
    expect(run.skipped.map((s) => s.employee_name)).toEqual(['Imtiaz Ali', 'Sadia Parveen']);
    const usman = d.payslip(run.id, run.payslips.find((p) => p.employee_id === 'emp-6')!.id);
    expect(usman.unpaid_leave_days).toBe(2);
    expect(usman.lines.map((l) => l.code)).toContain('UNPAID');
    expect(() => d.createRun('b-main', thisMonth)).toThrow();
    expect(() => d.bankCsv(run.id)).toThrow();
    d.transition(run.id, 'approve');
    expect(d.bankCsv(run.id).split('\n').filter(Boolean)).toHaveLength(10); // header + 9 bank accounts
    d.pay(run.id, `${thisMonth}-28`, 'Batch 1');
    expect(d.myPayslips()).toHaveLength(3);
    expect(() => d.deleteRun(run.id)).toThrow();
  });

  it('withholds tax and recovers loans when computing, without double-counting', () => {
    const d = new PayrollDemoBackend();
    const bilal = () => d.listLoans({ employee_id: 'emp-2' })[0];
    expect(bilal().recovered_minor).toBe(2000000); // two paid months
    expect(d.listLoans({ status: 'completed' }).map((l) => l.employee_name)).toEqual([
      'Fatima Noor',
    ]);
    const run = d.createRun('b-main', thisMonth);
    const slip = d.payslip(run.id, run.payslips.find((p) => p.employee_id === 'emp-2')!.id);
    expect(slip.lines.map((l) => l.code)).toEqual(expect.arrayContaining(['TAX', 'LOAN']));
    expect(bilal().recovered_minor).toBe(3000000);
    d.recompute(run.id);
    expect(bilal().recovered_minor).toBe(3000000);
    d.deleteRun(run.id);
    expect(bilal().recovered_minor).toBe(2000000);
  });

  it('records, cancels and certifies', () => {
    const d = new PayrollDemoBackend();
    const adv = d.createLoan({
      employee_id: 'emp-5',
      kind: 'advance',
      principal_minor: 1000000,
      installment_minor: 0,
      start_period: thisMonth,
    });
    expect(adv.installment_minor).toBe(1000000);
    expect(d.cancelLoan(adv.id).status).toBe('cancelled');
    expect(() => d.cancelLoan(adv.id)).toThrow();
    expect(() =>
      d.setTaxSlabs(2026, [{ from_minor: 5, to_minor: null, fixed_minor: 0, rate_bp: 0 }]),
    ).toThrow();
    const [y, m] = thisMonth.split('-').map(Number);
    const lastMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    const cert = d.taxCertificate(null, fiscalYearOf(lastMonth, 7));
    expect(cert.employee_name).toBe('Sana Malik');
    expect(cert.months.length).toBeGreaterThan(0);
    expect(cert.tax_minor).toBeGreaterThan(0);
    expect(d.myLoans()).toHaveLength(1);
  });
});
