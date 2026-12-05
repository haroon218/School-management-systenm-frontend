import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { EXPENSE_VIEW, VIEW } from './components/accounts-nav';

/** `/accounts` — general ledger (M14). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Chart of accounts',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/chart.page').then((m) => m.ChartPage),
  },
  {
    path: 'journals',
    title: 'Journals',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/journals.page').then((m) => m.JournalsPage),
  },
  {
    path: 'bills',
    title: 'Bills',
    canMatch: [permissionGuard],
    data: { permissions: EXPENSE_VIEW },
    loadComponent: () => import('./pages/bills.page').then((m) => m.BillsPage),
  },
  {
    path: 'income',
    title: 'Other income',
    canMatch: [permissionGuard],
    data: { permissions: EXPENSE_VIEW },
    loadComponent: () => import('./pages/income.page').then((m) => m.IncomePage),
  },
  {
    path: 'vendors',
    title: 'Vendors',
    canMatch: [permissionGuard],
    data: { permissions: EXPENSE_VIEW },
    loadComponent: () => import('./pages/vendors.page').then((m) => m.VendorsPage),
  },
  {
    path: 'money',
    title: 'Bank & cash',
    canMatch: [permissionGuard],
    data: { permissions: EXPENSE_VIEW },
    loadComponent: () => import('./pages/money.page').then((m) => m.MoneyPage),
  },
  {
    path: 'ledger',
    title: 'General ledger',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/ledger.page').then((m) => m.LedgerPage),
  },
  {
    path: 'trial-balance',
    title: 'Trial balance',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/trial-balance.page').then((m) => m.TrialBalancePage),
  },
  {
    path: 'fiscal-years',
    title: 'Fiscal years',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/fiscal-years.page').then((m) => m.FiscalYearsPage),
  },
];

export default routes;
