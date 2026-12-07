/** Permission sets used by the accounts routes and pages. */
export const VIEW = [
  'accounts.ledger.view',
  'accounts.setup.manage',
  'accounts.journal.create',
  'accounts.journal.approve',
];
export const SETUP = ['accounts.setup.manage'];
export const DRAFT = ['accounts.journal.create', 'accounts.journal.approve'];
export const SUBMIT = ['accounts.journal.create'];
export const APPROVE = ['accounts.journal.approve'];
export const EXPENSE = ['accounts.expense.manage'];
export const EXPENSE_APPROVE = ['accounts.expense.approve'];
export const EXPENSE_DRAFT = [...EXPENSE, ...EXPENSE_APPROVE];
export const EXPENSE_VIEW = ['accounts.ledger.view', ...EXPENSE_DRAFT];
export const ANY = [...VIEW, ...EXPENSE_DRAFT];
