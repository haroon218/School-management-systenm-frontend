import { HttpErrorResponse } from '@angular/common/http';
import { FeesDemoBackend } from './fees.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

describe('FeesDemoBackend', () => {
  it('manages heads and adds the standard ones once', () => {
    const d = new FeesDemoBackend();
    const before = d.listHeads().length;
    const all = d.addDefaultHeads();
    expect(all.length).toBeGreaterThan(before);
    expect(d.addDefaultHeads().length).toBe(all.length);
    expect(
      code(() => d.saveHead(null, { name: 'Dup', code: all[0].code, frequency: 'yearly' })),
    ).toBe('fee_head_code_taken');
    // A head used by a structure can't be deleted.
    const used = d.getStructure(d.listStructures({ academic_year_id: 'y-2627' })[0].id).lines[0]
      .fee_head_id;
    expect(code(() => d.deleteHead(used))).toBe('fee_head_in_use');
  });

  it('computes annual totals and plan amounts', () => {
    const d = new FeesDemoBackend();
    const s = d
      .listStructures({ academic_year_id: 'y-2627', class_id: 'cls-3' })
      .find((x) => !x.student_category)!;
    const full = d.getStructure(s.id);
    expect(full.annual_total_minor).toBe(full.lines.reduce((a, l) => a + l.annual_minor, 0));
    const plan = full.installment_plans[0];
    expect(plan.installments.reduce((a, i) => a + i.amount_minor, 0)).toBe(full.annual_total_minor);
  });

  it('refuses duplicates and edits to closed years', () => {
    const d = new FeesDemoBackend();
    const head = d.listHeads()[0].id;
    expect(
      code(() =>
        d.createStructure({
          branch_id: 'b-main',
          academic_year_id: 'y-2627',
          class_id: 'cls-1',
          name: 'x',
          lines: [],
        }),
      ),
    ).toBe('fee_structure_exists');
    const old = d.listStructures({ academic_year_id: 'y-2526' })[0];
    expect(code(() => d.replaceLines(old.id, [{ fee_head_id: head, amount_minor: 1 }]))).toBe(
      'year_closed',
    );
  });

  it('validates installment plans', () => {
    const d = new FeesDemoBackend();
    const s = d.listStructures({ academic_year_id: 'y-2627', class_id: 'cls-nur' })[0];
    const rows = [
      { label: 'A', due_date: '2026-04-10', percent: 60 },
      { label: 'B', due_date: '2026-09-10', percent: 30 },
    ];
    expect(
      code(() => d.savePlan(s.id, null, { name: 'Halves', is_default: true, installments: rows })),
    ).toBe('percent_total');
    rows[1].percent = 40;
    const p = d.savePlan(s.id, null, { name: 'Halves', is_default: true, installments: rows });
    expect(p.is_default).toBe(true);
    expect(
      code(() => d.savePlan(s.id, null, { name: 'halves', is_default: false, installments: rows })),
    ).toBe('installment_plan_exists');
  });

  it('grants, approves and revokes student discounts', () => {
    const d = new FeesDemoBackend();
    const manual = d
      .listTypes()
      .find((t) => t.rule === 'manual' && t.requires_approval && t.is_active)!;
    const auto = d.listTypes().find((t) => t.rule !== 'manual')!;
    const stu = d.searchStudents('')[0];
    expect(
      code(() =>
        d.grant(
          {
            student_id: stu.id,
            discount_type_id: auto.id,
            academic_year_id: 'y-2627',
            reason: 'x',
          },
          true,
        ),
      ),
    ).toBe('discount_not_manual');
    const input = {
      student_id: 'stu-new',
      discount_type_id: manual.id,
      academic_year_id: 'y-2627',
      reason: 'Need',
    };
    const g = d.grant(input, false);
    expect(g.status).toBe('pending');
    expect(code(() => d.grant(input, false))).toBe('discount_exists');
    expect(d.decide(g.id, 'approve', 'ok').status).toBe('approved');
    expect(code(() => d.decide(g.id, 'reject'))).toBe('discount_already_decided');
    expect(d.decide(g.id, 'revoke').status).toBe('revoked');
    // With approval rights the grant is approved immediately.
    expect(d.grant({ ...input, student_id: 'stu-other' }, true).status).toBe('approved');
  });
});
