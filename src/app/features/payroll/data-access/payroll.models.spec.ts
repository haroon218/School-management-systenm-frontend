import { describe, expect, it } from 'vitest';
import {
  claimProblem,
  claimProgress,
  type Claim,
  attendanceRulesProblem,
  arrearFor,
  arrearsLabel,
  incrementProblem,
  incrementRuleLabel,
  NIL_COMPONENT,
  raiseAmount,
  contribute,
  schemeProblem,
  SCHEME_TEMPLATES,
  shareLabel,
  computeSalary,
  DEFAULT_ATTENDANCE_RULES,
  dockedHalves,
  dockRuleText,
  hoursLabel,
  overtimePay,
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
  slipPayState,
  attendanceText,
  emailResultText,
  slipPaymentProblem,
  type PayslipRow,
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

describe('attendance rules (P2)', () => {
  it('docks every N marks and pays overtime like the API', () => {
    expect(dockedHalves(7, 3, 1)).toBe(2);
    expect(dockedHalves(2, 3, 1)).toBe(0);
    expect(dockedHalves(4, 0, 2)).toBe(0);
    const comp = { ...DEFAULT_ATTENDANCE_RULES, overtime_basis: 'component' as const };
    // 200,000 ÷ 30 days ÷ 8 h × 2 h × 1.5 = 2,500
    expect(overtimePay(comp, 200_000, 30, 120)).toBe(2_500);
    const hourly = {
      ...DEFAULT_ATTENDANCE_RULES,
      overtime_basis: 'hourly' as const,
      overtime_hourly_minor: 1_000,
    };
    expect(overtimePay(hourly, 0, 30, 90)).toBe(2_250);
    expect(overtimePay(DEFAULT_ATTENDANCE_RULES, 200_000, 30, 120)).toBe(0);
    expect([hoursLabel(90), hoursLabel(125), hoursLabel(45), hoursLabel(120)]).toEqual([
      '1.5 h',
      '2 h 5 min',
      '45 min',
      '2 h',
    ]);
  });

  it('describes and checks the rules', () => {
    expect(dockRuleText('Late arrivals', 3, 1)).toBe('Every 3 late arrivals dock half a day.');
    expect(dockRuleText('Late arrivals', 1, 2)).toBe('Every late arrival docks a full day.');
    expect(dockRuleText('Late arrivals', 0, 1)).toBe('Late arrivals are not docked.');
    expect(attendanceRulesProblem(DEFAULT_ATTENDANCE_RULES)).toBeNull();
    expect(
      attendanceRulesProblem({ ...DEFAULT_ATTENDANCE_RULES, overtime_basis: 'component' })?.field,
    ).toBe('overtime_component_id');
    expect(
      attendanceRulesProblem({ ...DEFAULT_ATTENDANCE_RULES, overtime_multiplier_bp: 5000 })?.field,
    ).toBe('overtime_multiplier_bp');
  });
});

describe('schemes (P3)', () => {
  const pf = SCHEME_TEMPLATES.find((t) => t.input.code === 'PF')!.input;

  it('works out shares with a ceiling and caps', () => {
    expect(contribute(pf, 80_000_00)).toEqual({
      base: 80_000_00,
      employee: 8_000_00,
      employer: 8_000_00,
    });
    const capped = { ...pf, base_ceiling_minor: 50_000_00, employer_cap_minor: 3_000_00 };
    expect(contribute(capped, 80_000_00)).toEqual({
      base: 50_000_00,
      employee: 5_000_00,
      employer: 3_000_00,
    });
    const fixed = { ...pf, employee_calc: 'fixed' as const, employee_fixed_minor: 370_00 };
    expect(contribute(fixed, 0).employee).toBe(370_00);
  });

  it('labels and checks schemes', () => {
    const m = (x: number) => `Rs ${x / 100}`;
    expect(shareLabel('percent', 1000, null, 'basic', m)).toBe(`${percentLabel(1000)} of basic`);
    expect(shareLabel('fixed', null, 37000, 'basic', m)).toBe('Rs 370');
    expect(shareLabel('none', null, null, 'basic', m)).toBe('—');
    expect(schemeProblem(pf)).toBeNull();
    expect(schemeProblem({ ...pf, code: 'p f' })?.field).toBe('code');
    expect(schemeProblem({ ...pf, employee_calc: 'none', employer_calc: 'none' })?.field).toBe(
      'employee_calc',
    );
    expect(schemeProblem({ ...pf, category: 'gratuity' })?.field).toBe('employee_calc');
  });
});

describe('increments and arrears (P4)', () => {
  const base = {
    label: '',
    effective_from: '2026-07-01',
    mode: 'percent' as const,
    target: 'basic' as const,
    rate_bp: 1000,
    amount_minor: null,
    round_to_minor: 0,
  };

  it('raises amounts like the API', () => {
    expect(raiseAmount(base, 10_000_000)).toBe(11_000_000);
    expect(raiseAmount({ ...base, rate_bp: 750, round_to_minor: 100_000 }, 10_000_000)).toBe(
      10_800_000,
    );
    expect(raiseAmount({ ...base, mode: 'fixed', rate_bp: null, amount_minor: 500_000 }, 100)).toBe(
      500_100,
    );
    expect(raiseAmount({ ...base, rate_bp: -333 }, 1_000)).toBe(967);
    expect(raiseAmount({ ...base, mode: 'fixed', amount_minor: -5_000 }, 1_000)).toBe(0);
  });

  it('checks and describes increments', () => {
    expect(incrementProblem(base)).toBeNull();
    expect(incrementProblem({ ...base, effective_from: '' })?.field).toBe('effective_from');
    expect(incrementProblem({ ...base, rate_bp: null })?.field).toBe('rate_bp');
    expect(incrementProblem({ ...base, rate_bp: 30000 })?.field).toBe('rate_bp');
    expect(
      incrementProblem({ ...base, mode: 'fixed', target: 'earnings', amount_minor: 5 })?.field,
    ).toBe('target');
    const m = (x: number) => `Rs ${x / 100}`;
    expect(incrementRuleLabel(base, m)).toBe(`+${percentLabel(1000)} on basic`);
    expect(incrementRuleLabel({ ...base, mode: 'fixed', amount_minor: -50000 }, m)).toBe(
      '−Rs 500 on basic',
    );
  });

  it('works out a month of arrears, scaled by docking and less what was settled', () => {
    const line = (code: string, amount: number, kind: 'earning' | 'deduction' = 'earning') => ({
      component_id: code === 'BASIC' || code === 'HRA' ? `pc-${code}` : NIL_COMPONENT,
      code,
      name: code,
      kind,
      is_taxable: code === 'BASIC',
      amount_minor: amount,
    });
    const paid = [line('BASIC', 100_000), line('HRA', 45_000), line('OT_E_BONUS', 5_000)];
    // Due 159,500 (110,000 basic + 49,500 HRA): 14,500 more, taxable 10,000.
    expect(arrearFor(paid, 159_500, 110_000)).toEqual({ amount: 14_500, taxable: 10_000 });
    expect(arrearFor(paid, 159_500, 110_000, 14_500, 10_000)).toEqual({ amount: 0, taxable: 0 });
    // Three of thirty days docked: the month's difference × 27/30.
    const docked = [...paid, line('UNPAID', 14_500, 'deduction')];
    expect(arrearFor(docked, 159_500, 110_000).amount).toBe(13_050);
    // Salary lowered: negative.
    expect(arrearFor(paid, 140_000, 95_000).amount).toBe(-5_000);
    expect(arrearsLabel('Arrears', '2026-03', '2026-03')).toBe('Arrears (March 2026)');
    expect(arrearsLabel('Arrears', '2026-03', '2026-05')).toBe('Arrears (March – May 2026)');
    expect(arrearsLabel('Arrears', '2025-12', '2026-01')).toBe(
      'Arrears (December 2025 – January 2026)',
    );
  });
});

describe('holds and part-payments (P5)', () => {
  const row = (over: Partial<PayslipRow> = {}): PayslipRow => ({
    id: 's1',
    employee_id: 'e1',
    employee_name: 'A',
    employee_code: 'E1',
    designation_name: '',
    payable_days: 30,
    unpaid_leave_days: 0,
    absent_days: 0,
    gross_minor: 120000,
    deductions_minor: 20000,
    net_minor: 100000,
    pay_mode: 'bank',
    ...over,
  });

  it('works out where a payslip stands', () => {
    expect(slipPayState(row())).toBe('unpaid');
    expect(slipPayState(row({ held: true, paid_minor: 50000 }))).toBe('held');
    expect(slipPayState(row({ paid_minor: 50000 }))).toBe('part_paid');
    expect(slipPayState(row({ paid_minor: 100000 }))).toBe('paid');
    expect(slipPayState(row({ net_minor: 0 }))).toBe('paid');
  });

  it('says why a payment would be refused', () => {
    expect(slipPaymentProblem(row(), 'computed', null)).toMatch(/Approve/);
    expect(slipPaymentProblem(row({ held: true }), 'paid', null)).toMatch(/Release/);
    expect(slipPaymentProblem(row({ paid_minor: 100000 }), 'paid', null)).toMatch(/fully paid/);
    expect(slipPaymentProblem(row({ paid_minor: 40000 }), 'paid', 70000)).toMatch(/more than/);
    expect(slipPaymentProblem(row({ paid_minor: 40000 }), 'paid', 60000)).toBeNull();
    expect(slipPaymentProblem(row(), 'approved', 0)).toMatch(/above zero/);
  });
});

describe('payslips out (P6)', () => {
  it('summarises attendance like the API email', () => {
    const none = {
      marked: 0,
      present: 0,
      late: 0,
      half_day: 0,
      absent: 0,
      on_leave: 0,
      left_early: 0,
      overtime_minutes: 0,
    };
    expect(attendanceText(none)).toBe('No attendance marked');
    expect(
      attendanceText({
        ...none,
        marked: 24,
        present: 20,
        late: 2,
        absent: 1,
        on_leave: 1,
        overtime_minutes: 95,
      }),
    ).toBe('20 present · 2 late · 1 absent · 1 on leave · 1h 35m overtime');
  });

  it('words an email result', () => {
    expect(emailResultText({ sent: 1, held: 0, no_email: [] })).toBe('1 payslip emailed');
    expect(
      emailResultText({
        sent: 9,
        held: 1,
        no_email: [{ payslip_id: 'x', employee_name: 'A', employee_code: 'E' }],
      }),
    ).toBe('9 payslips emailed · 1 without an email address · 1 held');
  });
});

describe('expense claims (P7)', () => {
  const base = {
    category: 'travel' as const,
    title: 'Taxi',
    expense_date: '2026-12-01',
    amount_minor: 1000,
  };
  it('checks a new claim like the API', () => {
    const today = '2026-12-09';
    expect(claimProblem(base, today)).toBeNull();
    expect(claimProblem({ ...base, title: '  ' }, today)?.field).toBe('title');
    expect(claimProblem({ ...base, expense_date: '2026-12-10' }, today)?.message).toMatch(/future/);
    expect(claimProblem({ ...base, expense_date: '2025-12-09' }, today)).toBeNull();
    expect(claimProblem({ ...base, expense_date: '2025-12-08' }, today)?.message).toMatch(
      /12 months/,
    );
    expect(claimProblem({ ...base, amount_minor: 0 }, today)?.field).toBe('amount_minor');
    expect(claimProblem({ ...base, note: 'x'.repeat(501) }, today)?.field).toBe('note');
  });

  it('says where a claim stands', () => {
    const c = {
      state: 'in_payroll',
      run_period: '2026-12',
      pay_via: 'payroll',
      paid_mode: null,
    } as unknown as Claim;
    expect(claimProgress(c)).toBe('On the December 2026 payroll; paid with that salary.');
    expect(claimProgress({ ...c, state: 'paid' })).toBe('Paid with the December 2026 salary.');
    expect(claimProgress({ ...c, state: 'paid', run_period: null, paid_mode: 'cash' })).toBe(
      'Paid by Accounts (cash).',
    );
    expect(claimProgress({ ...c, state: 'approved', pay_via: 'accounts' })).toBe(
      'Approved; Accounts will pay it.',
    );
  });
});
