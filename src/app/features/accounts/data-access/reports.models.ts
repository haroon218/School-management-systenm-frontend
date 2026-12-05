import type { Account, AccountType, SourceType } from './accounts.models';
import { toMinor } from '../../../shared/utils/money';

/** Financial statements, budgets and bank reconciliation (M14 3.9, D055). Money is integer minor units. */

export interface StatementRow {
  account_id: string;
  parent_id: string | null;
  code: string;
  name: string;
  is_group: boolean;
  depth: number;
  amount_minor: number;
}

export interface StatementSection {
  type: AccountType;
  rows: StatementRow[];
  total_minor: number;
}

export interface ProfitLoss {
  from: string;
  to: string;
  income: StatementSection;
  expenses: StatementSection;
  net_minor: number;
}

export interface BalanceSheet {
  as_of: string;
  assets: StatementSection;
  liabilities: StatementSection;
  equity: StatementSection;
  surplus_minor: number;
  liabilities_and_equity_minor: number;
  balanced: boolean;
}

export interface CashFlowRow {
  source_type: SourceType;
  inflow_minor: number;
  outflow_minor: number;
  net_minor: number;
  entries: number;
}

export interface CashFlow {
  from: string;
  to: string;
  opening_minor: number;
  rows: CashFlowRow[];
  inflow_minor: number;
  outflow_minor: number;
  closing_minor: number;
}

export interface DayBookLine {
  account_code: string;
  account_name: string;
  memo: string | null;
  debit_minor: number;
  credit_minor: number;
}

export interface DayBookEntry {
  id: string;
  number: string | null;
  date: string;
  source_type: SourceType;
  memo: string | null;
  branch_name: string;
  status: string;
  total_minor: number;
  lines: DayBookLine[];
}

export interface DayBook {
  from: string;
  to: string;
  entries: DayBookEntry[];
  debit_minor: number;
  credit_minor: number;
  truncated: boolean;
}

export interface Budget {
  id: string;
  fiscal_year_id: string;
  fiscal_year_name: string;
  branch_id: string | null;
  branch_name: string | null;
  name: string;
  notes: string | null;
  total_minor: number;
  line_count: number;
  created_at: string;
}

export interface BudgetLine {
  account_id: string;
  code: string;
  name: string;
  type: AccountType;
  amount_minor: number;
}

export interface BudgetDetail extends Budget {
  lines: BudgetLine[];
}

export interface BudgetInput {
  fiscal_year_id: string;
  branch_id?: string;
  name: string;
  notes?: string;
  lines: { account_id: string; amount_minor: number }[];
}

export interface VarianceRow extends BudgetLine {
  budget_to_date_minor: number;
  actual_minor: number;
  /** Favourable when positive. */
  variance_minor: number;
  used_pct: number;
}

export interface VarianceTotals {
  budget_minor: number;
  budget_to_date_minor: number;
  actual_minor: number;
  variance_minor: number;
}

export interface BudgetVariance {
  budget: Budget;
  from: string;
  to: string;
  days_elapsed: number;
  days_in_year: number;
  rows: VarianceRow[];
  income: VarianceTotals;
  expenses: VarianceTotals;
}

export interface Reconciliation {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  statement_date: string;
  statement_balance_minor: number;
  opening_balance_minor: number;
  status: 'open' | 'completed';
  cleared_count: number;
  completed_at: string | null;
  created_at: string;
}

export interface ReconLine {
  id: string;
  entry_id: string;
  number: string | null;
  date: string;
  source_type: SourceType;
  memo: string | null;
  debit_minor: number;
  credit_minor: number;
  cleared: boolean;
}

export interface ReconciliationDetail extends Reconciliation {
  lines: ReconLine[];
  cleared_debit_minor: number;
  cleared_credit_minor: number;
  cleared_balance_minor: number;
  difference_minor: number;
  uncleared_debit_minor: number;
  uncleared_credit_minor: number;
  truncated: boolean;
}

export interface ReconciliationInput {
  account_id?: string;
  statement_date: string;
  statement_balance_minor: number;
}

export const REPORT_ERRORS: Record<string, string> = {
  budget_exists: 'A budget with this name already exists for that year.',
  reconciliation_open:
    'This account already has an open reconciliation. Finish or discard it first.',
  not_balanced: 'The cleared balance doesn’t match the statement yet.',
  line_cleared: 'A line was already cleared in another reconciliation.',
  invalid_status: 'This reconciliation is already completed.',
};

/** Variance tone: over budget on an expense (or behind on income) is bad. */
export function varianceTone(v: number): 'success' | 'danger' | 'neutral' {
  return v > 0 ? 'success' : v < 0 ? 'danger' : 'neutral';
}

/** Cleared sums of a reconciliation from its lines, as the API computes them. */
export function reconSums(
  opening: number,
  statement: number,
  lines: Pick<ReconLine, 'debit_minor' | 'credit_minor' | 'cleared'>[],
): { cleared_balance_minor: number; difference_minor: number; cleared: number } {
  let dr = 0;
  let cr = 0;
  let n = 0;
  for (const l of lines)
    if (l.cleared) {
      dr += l.debit_minor;
      cr += l.credit_minor;
      n++;
    }
  const bal = opening + dr - cr;
  return { cleared_balance_minor: bal, difference_minor: statement - bal, cleared: n };
}

/** A budget line as typed in the form (amount as text). */
export interface DraftBudgetLine {
  account_id: string;
  amount: string;
}

/** Validate budget lines the way the API does; blank rows are ignored. */
export function checkBudget(lines: DraftBudgetLine[]): {
  total: number;
  lineErrors: (string | null)[];
  lines: { account_id: string; amount_minor: number }[];
  error: string | null;
} {
  const seen = new Set<string>();
  const out: { account_id: string; amount_minor: number }[] = [];
  let total = 0;
  const lineErrors = lines.map((l) => {
    if (!l.account_id && !l.amount.trim()) return null;
    if (!l.account_id) return 'Choose an account.';
    if (seen.has(l.account_id)) return 'This account is already in the budget.';
    seen.add(l.account_id);
    const m = toMinor(l.amount);
    if (m === null || m < 0) return 'Enter an amount of zero or more.';
    total += m;
    out.push({ account_id: l.account_id, amount_minor: m });
    return null;
  });
  const bad = lineErrors.some((e) => e);
  return {
    total,
    lineErrors,
    lines: out,
    error: bad ? 'Fix the highlighted lines.' : out.length ? null : 'Add at least one line.',
  };
}

/** Combobox options for budget lines: income then expense posting accounts (inactive only if already used). */
export function budgetAccountOptions(
  accounts: Account[],
  used: string[] = [],
): { value: string; label: string }[] {
  const keep = new Set(used);
  return accounts
    .filter(
      (a) =>
        !a.is_group &&
        (a.type === 'income' || a.type === 'expense') &&
        (a.is_active || keep.has(a.id)),
    )
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'income' ? -1 : 1))
    .map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }));
}
