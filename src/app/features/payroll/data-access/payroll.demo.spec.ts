import { describe, expect, it } from 'vitest';
import { PayrollDemoBackend } from './payroll.demo';
import { fiscalYearOf, SCHEME_TEMPLATES } from './payroll.models';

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

/** The problem code a demo call fails with. */
function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return (e as { error?: { code?: string } }).error?.code;
  }
  return undefined;
}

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

  it('adds one-time pay, caps deductions at net pay and overrides recovery (P1)', () => {
    const d = new PayrollDemoBackend();
    const run = d.createRun('b-main', thisMonth);
    const slipOf = (emp: string) =>
      d.payslip(run.id, d.getRun(run.id).payslips.find((p) => p.employee_id === emp)!.id);
    const before = slipOf('emp-3');
    const a = d.addAdjustments(run.id, [
      {
        employee_id: 'emp-3',
        kind: 'earning',
        category: 'bonus',
        label: 'Eid bonus',
        amount_minor: 500000,
        is_taxable: true,
        note: '',
      },
      {
        employee_id: 'emp-3',
        kind: 'deduction',
        category: 'fine',
        label: '',
        amount_minor: 10000,
        is_taxable: false,
        note: '',
      },
      {
        employee_id: 'emp-4',
        kind: 'deduction',
        category: 'recovery',
        label: 'Laptop',
        amount_minor: 999_999_999,
        is_taxable: false,
        note: '',
      },
    ]);
    expect(a.items).toHaveLength(3);
    expect(a.items.find((i) => i.category === 'fine')!.label).toBe('Fine');
    const after = slipOf('emp-3');
    expect(after.gross_minor).toBe(before.gross_minor + 500000);
    expect(after.lines.map((l) => l.code)).toEqual(
      expect.arrayContaining(['OT_E_BONUS', 'OT_D_FINE']),
    );
    const laptop = a.items.find((i) => i.label === 'Laptop')!;
    expect(laptop.applied_minor).toBeLessThan(laptop.amount_minor);
    expect(slipOf('emp-4').net_minor).toBe(0);
    expect(() =>
      d.addAdjustments(run.id, [
        {
          employee_id: 'emp-3',
          kind: 'earning',
          category: 'fine',
          label: '',
          amount_minor: 1,
          is_taxable: false,
          note: '',
        },
      ]),
    ).toThrow();
    expect(() =>
      d.addAdjustments(run.id, [
        {
          employee_id: 'nobody',
          kind: 'earning',
          category: 'bonus',
          label: '',
          amount_minor: 1,
          is_taxable: false,
          note: '',
        },
      ]),
    ).toThrow();

    const loan = a.recoveries.find((r) => r.employee_id === 'emp-2')!;
    expect(loan.planned_minor).toBe(loan.installment_minor);
    const skipped = d.setRecovery(run.id, loan.loan_id, 0, 'Hardship');
    const row = skipped.recoveries.find((r) => r.loan_id === loan.loan_id)!;
    expect(row.override_minor).toBe(0);
    expect(row.recovered_minor).toBe(0);
    expect(slipOf('emp-2').lines.map((l) => l.code)).not.toContain('LOAN');
    expect(() => d.setRecovery(run.id, loan.loan_id, loan.outstanding_minor + 1, '')).toThrow();
    d.setRecovery(run.id, loan.loan_id, null, '');
    expect(slipOf('emp-2').lines.map((l) => l.code)).toContain('LOAN');

    const imp = d.importAdjustments(
      run.id,
      'Employee Code,Category,Amount\nEMP-005,overtime,1500\nEMP-999,bonus,1\n',
    );
    expect(imp.records).toHaveLength(1);
    expect(imp.records[0].amount_minor).toBe(150000);
    expect(imp.problems[0].row).toBe(3);
    expect(d.adjustmentTemplate(run.id).split('\n')).toHaveLength(15);

    d.deleteAdjustment(run.id, laptop.id);
    expect(slipOf('emp-4').net_minor).toBeGreaterThan(0);
    d.transition(run.id, 'approve');
    expect(d.runAdjustments(run.id).editable).toBe(false);
    expect(() => d.deleteAdjustment(run.id, a.items[0].id)).toThrow();
  });

  it('applies attendance rules when computing (P2)', () => {
    const d = new PayrollDemoBackend();
    const run = d.createRun('b-main', thisMonth);
    const slipOf = (emp: string) =>
      d.payslip(run.id, d.getRun(run.id).payslips.find((p) => p.employee_id === emp)!.id);
    const codes = (emp: string) => slipOf(emp).lines.map((l) => l.code);
    expect(codes('emp-3')).not.toContain('LATE');
    expect(() =>
      d.setAttendanceRules({ ...d.attendanceRules(), overtime_basis: 'component' }),
    ).toThrow();
    d.setAttendanceRules({
      ...d.attendanceRules(),
      late_count: 3,
      early_count: 1,
      early_halves: 2,
      overtime_basis: 'gross',
    });
    const before = slipOf('emp-4').gross_minor;
    d.recompute(run.id);
    const fatima = slipOf('emp-3').lines.find((l) => l.code === 'LATE')!;
    expect(fatima.name).toBe('Late arrivals (4 → half a day)');
    const hamza = slipOf('emp-4');
    expect(hamza.lines.find((l) => l.code === 'EARLY')!.name).toBe('Early leaving (2 → 2 days)');
    const ot = hamza.lines.find((l) => l.code === 'OVERTIME')!;
    expect(ot.name).toBe('Overtime (6 h)');
    expect(hamza.gross_minor).toBe(before + ot.amount_minor);
  });

  it('works out schemes on payslips and reports approved contributions (P3)', () => {
    const d = new PayrollDemoBackend();
    const pf = d.saveScheme(null, {
      ...SCHEME_TEMPLATES.find((t) => t.input.code === 'PF')!.input,
      employee_tax_deductible: true,
    });
    const ins = d.saveScheme(
      null,
      SCHEME_TEMPLATES.find((t) => t.input.category === 'health_insurance')!.input,
    );
    expect(() => d.saveScheme(null, { ...pf, name: 'Again' })).toThrow();
    d.setSchemeMembers(ins.id, [{ employee_id: 'emp-6', member_number: 'H-1' }]);
    const run = d.createRun('b-main', thisMonth);
    const slipOf = (emp: string) =>
      d.payslip(run.id, d.getRun(run.id).payslips.find((p) => p.employee_id === emp)!.id);
    const usman = slipOf('emp-6');
    const own = usman.lines.find((l) => l.code === 'SC_PF')!;
    expect(own.kind).toBe('deduction');
    expect(usman.contributions!.map((c) => c.code).sort()).toEqual(['HI', 'PF']);
    const c = usman.contributions!.find((x) => x.code === 'PF')!;
    expect(c.employee_minor).toBe(own.amount_minor);
    expect(c.employer_minor).toBe(c.employee_minor);
    expect(slipOf('emp-4').contributions!.map((x) => x.code)).toEqual(['PF']);
    expect(d.getRun(run.id).employer_minor).toBeGreaterThan(0);
    // Nothing reported until the run is approved.
    expect(d.contributions(pf.id, thisMonth, thisMonth).rows).toHaveLength(0);
    d.transition(run.id, 'approve');
    const rep = d.contributions(pf.id, thisMonth, thisMonth);
    expect(rep.employees).toBe(12);
    expect(rep.employer_minor).toBe(rep.employee_minor);
    expect(d.contributionsCsv(ins.id, thisMonth, thisMonth)).toContain('H-1');
    expect(() => d.deleteScheme(pf.id)).toThrow();
    expect(d.schemes().find((x) => x.id === ins.id)!.member_count).toBe(1);
  });

  it('applies a backdated increment and pays arrears on the next run (P4)', () => {
    const d = new PayrollDemoBackend();
    const twoBack = new Date();
    twoBack.setDate(1);
    twoBack.setMonth(twoBack.getMonth() - 2);
    const from = `${twoBack.getFullYear()}-${String(twoBack.getMonth() + 1).padStart(2, '0')}-01`;
    const input = {
      label: 'Annual 10%',
      effective_from: from,
      mode: 'percent' as const,
      target: 'basic' as const,
      rate_bp: 1000,
      amount_minor: null,
      round_to_minor: 100,
      designation_ids: [] as string[],
    };
    const pv = d.previewIncrement(input);
    expect(pv.employees).toBe(12);
    expect(pv.rows.filter((r) => r.skip).map((r) => r.skip)).toEqual(['no_salary', 'no_salary']);
    expect(pv.arrears_months).toBe(2);
    const teachers = d.previewIncrement({
      ...input,
      designation_ids: [d.designations().find((x) => x.name === 'Principal')!.id],
    });
    expect(teachers.rows.map((r) => r.full_name)).toEqual(['Sana Malik']);
    const ayesha = pv.rows.find((r) => r.employee_id === 'emp-1')!;
    const inc = d.applyIncrement(input);
    expect(inc.employees).toBe(12);
    expect(d.increments()[0].live).toBe(12);
    expect(() => d.applyIncrement(input)).toThrow();

    const run = d.createRun('b-main', thisMonth);
    const slip = d.payslip(run.id, run.payslips.find((p) => p.employee_id === 'emp-1')!.id);
    const ar = slip.lines.find((l) => l.code === 'ARREARS')!;
    const diff = ayesha.gross_after_minor - ayesha.gross_before_minor;
    expect(ar.amount_minor).toBe(2 * diff);
    expect(slip.arrears!.map((a) => a.amount_minor)).toEqual([diff, diff]);
    // Recomputing doesn't pay twice.
    d.recompute(run.id);
    const again = d.payslip(
      run.id,
      d.getRun(run.id).payslips.find((p) => p.employee_id === 'emp-1')!.id,
    );
    expect(again.lines.filter((l) => l.code === 'ARREARS').map((l) => l.amount_minor)).toEqual([
      2 * diff,
    ]);
  });

  it('holds a payslip, pays the rest and settles it in parts before locking (P5)', () => {
    const d = new PayrollDemoBackend();
    const seeded = d
      .listRuns(new Date().getFullYear())
      .concat(d.listRuns(new Date().getFullYear() - 1));
    const old = d.getRun(seeded.find((r) => r.status === 'paid')!.id);
    expect(old.outstanding_minor).toBe(0);
    expect(old.paid_minor).toBe(old.net_minor);

    const run = d.createRun('b-main', thisMonth);
    const bank = run.payslips.find((p) => p.pay_mode === 'bank')!;
    const cash = run.payslips.find((p) => p.pay_mode !== 'bank')!;
    expect(codeOf(() => d.paySlip(run.id, bank.id, { paid_on: `${thisMonth}-01` }))).toBe(
      'invalid_status',
    );
    d.holdPayslip(run.id, bank.id, true, 'Documents pending');
    expect(d.getRun(run.id).held_count).toBe(1);
    d.transition(run.id, 'approve');
    expect(d.bankCsv(run.id).split('\n').filter(Boolean)).toHaveLength(9); // held left out
    expect(codeOf(() => d.setPayMode(run.id, cash.id, 'bank'))).toBe('no_bank_account');

    let r = d.pay(run.id, `${thisMonth}-28`, 'Batch 1');
    expect(r.status).toBe('paid');
    expect(r.outstanding_minor).toBe(bank.net_minor);
    expect(r.payslips.find((p) => p.id === bank.id)!.paid_minor).toBe(0);
    expect(codeOf(() => d.transition(run.id, 'lock'))).toBe('pay_outstanding');
    expect(codeOf(() => d.paySlip(run.id, bank.id, { paid_on: `${thisMonth}-28` }))).toBe(
      'payslip_held',
    );

    d.holdPayslip(run.id, bank.id, false);
    const half = Math.floor(bank.net_minor / 2);
    let slip = d.paySlip(run.id, bank.id, {
      amount_minor: half,
      paid_on: `${thisMonth}-28`,
      mode: 'cash',
    });
    expect(slip.outstanding_minor).toBe(bank.net_minor - half);
    expect(
      codeOf(() =>
        d.paySlip(run.id, bank.id, { amount_minor: bank.net_minor, paid_on: `${thisMonth}-28` }),
      ),
    ).toBe('validation_failed');
    slip = d.paySlip(run.id, bank.id, { paid_on: `${thisMonth}-29`, reference: 'CHQ 12' });
    expect(slip.payments!.map((p) => p.mode)).toEqual(['cash', 'bank']);
    expect(codeOf(() => d.holdPayslip(run.id, bank.id, true))).toBe('payslip_paid');
    r = d.transition(run.id, 'lock');
    expect(r.status).toBe('locked');
    expect(r.outstanding_minor).toBe(0);
  });

  it('shows chosen payslip extras and emails payslips, on lock too (P6)', () => {
    const d = new PayrollDemoBackend();
    const run = d.createRun('b-main', thisMonth);
    const ayesha = run.payslips.find((p) => p.employee_id === 'emp-1')!;
    let slip = d.payslip(run.id, ayesha.id);
    expect(slip.ytd!.months).toBeGreaterThanOrEqual(1);
    expect(slip.ytd!.net_minor).toBeGreaterThanOrEqual(slip.net_minor);
    expect(slip.leave).toBeNull();
    expect(slip.attendance).toBeNull();

    d.setPayslipOptions({
      email_on_lock: true,
      show_ytd: false,
      show_leave: true,
      show_attendance: true,
    });
    slip = d.payslip(run.id, ayesha.id);
    expect(slip.ytd).toBeNull();
    expect(slip.leave!.find((l) => l.code === 'CL')).toMatchObject({
      allowed: 10,
      used: 2,
      remaining: 8,
    });
    expect(slip.attendance!.marked).toBeGreaterThan(20);

    expect(codeOf(() => d.emailPayslips(run.id))).toBe('email_not_ready');
    d.transition(run.id, 'approve');
    d.pay(run.id, `${thisMonth}-28`);
    const one = d.emailPayslips(run.id, [ayesha.id]);
    expect(one).toEqual({ sent: 1, held: 0, no_email: [] });
    expect(d.getRun(run.id).emailed_count).toBe(1);
    expect(codeOf(() => d.emailPayslips(run.id, ['nope']))).toBe('not_found');

    const locked = d.transition(run.id, 'lock'); // emails everyone with an address
    expect(locked.emailed_count).toBe(run.employees - 2);
    expect(d.payslip(run.id, ayesha.id).email_count).toBe(2);
    const again = d.emailPayslips(run.id);
    expect(again.no_email.map((n) => n.employee_name)).toEqual(['Kashif Iqbal', 'Rashid Mehmood']);
  });
});

describe('PayrollDemoBackend expense claims (P7)', () => {
  const thisMonth = new Date().toISOString().slice(0, 7);
  const today = new Date().toISOString().slice(0, 10);

  it('seeds claims in every state and paid the old one with salary', () => {
    const d = new PayrollDemoBackend();
    const states = d.claims().map((c) => c.state);
    for (const s of ['submitted', 'approved', 'paid', 'rejected'] as const)
      expect(states).toContain(s);
    const printing = d.claims().find((c) => c.title === 'Exam paper printing')!;
    expect(printing.state).toBe('paid');
    expect(printing.run_period).not.toBeNull();
    expect(d.myClaims().every((c) => c.employee_id === 'emp-9')).toBe(true);
  });

  it('submits, decides, pays from Accounts and through payroll', () => {
    const d = new PayrollDemoBackend();
    const r = d.registerReceipt('taxi.pdf', 'application/pdf', 1000);
    expect(codeOf(() => d.registerReceipt('x.exe', 'application/x-msdownload', 10))).toBe(
      'mime_not_allowed',
    );
    const mine = d.submitClaim({
      category: 'travel',
      title: ' Taxi ',
      expense_date: today,
      amount_minor: 50000,
      receipts: [r.id],
    });
    expect(mine).toMatchObject({ state: 'submitted', title: 'Taxi', receipt_count: 1 });
    expect(d.myClaim(mine.id).receipts![0].file_name).toBe('taxi.pdf');
    expect(codeOf(() => d.decideClaim(mine.id, { approve: true }))).toBe('own_claim');
    expect(d.withdrawClaim(mine.id).state).toBe('cancelled');
    expect(codeOf(() => d.withdrawClaim(mine.id))).toBe('invalid_status');

    const waiting = d.claims({ state: 'submitted' }).filter((c) => c.employee_id !== 'emp-9');
    const [taxi, fair] = waiting;
    expect(codeOf(() => d.decideClaim(taxi.id, { approve: false }))).toBe('validation_failed');
    expect(
      codeOf(() =>
        d.decideClaim(taxi.id, { approve: true, approved_minor: taxi.amount_minor + 1 }),
      ),
    ).toBe('validation_failed');
    const cash = d.decideClaim(taxi.id, {
      approve: true,
      approved_minor: 20000,
      pay_via: 'accounts',
    });
    expect(cash).toMatchObject({ state: 'approved', approved_minor: 20000, pay_via: 'accounts' });
    const paid = d.payClaim(taxi.id, { paid_on: today, mode: 'cash', reference: 'PV-1' });
    expect(paid).toMatchObject({ state: 'paid', paid_mode: 'cash', payment_ref: 'PV-1' });
    expect(codeOf(() => d.payClaim(taxi.id, { paid_on: today, mode: 'cash' }))).toBe('not_payable');

    d.decideClaim(fair.id, { approve: true });
    const run = d.createRun('b-main', thisMonth);
    const onRun = d.claim(fair.id);
    expect(onRun).toMatchObject({ state: 'in_payroll', run_period: thisMonth });
    expect(codeOf(() => d.payClaim(fair.id, { paid_on: today, mode: 'bank' }))).toBe('not_payable');
    const row = run.payslips.find((p) => p.employee_id === fair.employee_id)!;
    const line = d
      .payslip(run.id, row.id)
      .lines.find((l) => l.code === 'CLAIM' && l.name.includes(fair.title))!;
    expect(line).toMatchObject({
      kind: 'earning',
      is_taxable: false,
      amount_minor: fair.amount_minor,
    });

    d.deleteRun(run.id);
    expect(d.claim(fair.id).state).toBe('approved');
    const again = d.createRun('b-main', thisMonth);
    d.transition(again.id, 'approve');
    d.pay(again.id, today);
    expect(d.claim(fair.id)).toMatchObject({ state: 'paid', paid_on: today });
  });
});
