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
