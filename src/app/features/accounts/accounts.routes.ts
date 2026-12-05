import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { VIEW } from './components/accounts-nav';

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
