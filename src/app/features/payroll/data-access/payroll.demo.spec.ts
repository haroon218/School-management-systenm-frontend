import { describe, expect, it } from 'vitest';
import { PayrollDemoBackend } from './payroll.demo';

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
    expect(usman.lines.at(-1)!.code).toBe('UNPAID');
    expect(() => d.createRun('b-main', thisMonth)).toThrow();
    expect(() => d.bankCsv(run.id)).toThrow();
    d.transition(run.id, 'approve');
    expect(d.bankCsv(run.id).split('\n').filter(Boolean)).toHaveLength(10); // header + 9 bank accounts
    d.pay(run.id, `${thisMonth}-28`, 'Batch 1');
    expect(d.myPayslips()).toHaveLength(3);
    expect(() => d.deleteRun(run.id)).toThrow();
  });
});
