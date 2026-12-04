import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';

const SETUP = { permissions: ['fees.setup.view'] };
/** Payments, receipts, ledgers and defaulters: the fee desk or anyone who can see invoices. */
const DESK = { permissions: ['fees.invoice.view', 'fees.payment.create'] };

const routes: Routes = [
  {
    // The fee desk dashboard for whoever sees dashboards and fees; everyone else falls through to a list.
    path: '',
    pathMatch: 'full',
    title: 'Fee desk',
    canMatch: [
      () =>
        inject(AuthService).can('reports.dashboard.view') &&
        inject(AuthService).canAny(['fees.invoice.view', 'fees.payment.create']),
    ],
    loadComponent: () => import('./pages/fees-dashboard.page').then((m) => m.FeesDashboardPage),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const auth = inject(AuthService);
      if (auth.can('fees.invoice.view')) return 'invoices';
      if (auth.can('fees.payment.create')) return 'collect';
      return auth.can('fees.setup.view') ? 'setup/structures' : 'discounts';
    },
  },
  {
    path: 'invoices',
    title: 'Invoices',
    canMatch: [permissionGuard],
    data: { permissions: ['fees.invoice.view'] },
    loadComponent: () => import('./pages/invoices.page').then((m) => m.InvoicesPage),
  },
  {
    path: 'invoices/:id/challan',
    title: 'Fee challan',
    canMatch: [permissionGuard],
    data: { permissions: ['fees.invoice.view'] },
    loadComponent: () => import('./pages/challan.page').then((m) => m.ChallanPage),
  },
  {
    path: 'generate',
    title: 'Generate invoices',
    canMatch: [permissionGuard],
    data: { permissions: ['fees.invoice.create'] },
    loadComponent: () => import('./pages/generate.page').then((m) => m.GeneratePage),
  },
  {
    path: 'collect',
    title: 'Collect fees',
    canMatch: [permissionGuard],
    data: { permissions: ['fees.payment.create'] },
    loadComponent: () => import('./pages/collect.page').then((m) => m.CollectPage),
  },
  {
    path: 'payments',
    title: 'Payments',
    canMatch: [permissionGuard],
    data: DESK,
    loadComponent: () => import('./pages/payments.page').then((m) => m.PaymentsPage),
  },
  {
    path: 'payments/:id/receipt',
    title: 'Fee receipt',
    canMatch: [permissionGuard],
    data: DESK,
    loadComponent: () => import('./pages/receipt.page').then((m) => m.ReceiptPage),
  },
  {
    path: 'ledger/family/:guardianId',
    title: 'Family statement',
    canMatch: [permissionGuard],
    data: DESK,
    loadComponent: () => import('./pages/ledger.page').then((m) => m.LedgerPage),
  },
  {
    path: 'ledger/:studentId',
    title: 'Fee statement',
    canMatch: [permissionGuard],
    data: DESK,
    loadComponent: () => import('./pages/ledger.page').then((m) => m.LedgerPage),
  },
  {
    path: 'defaulters',
    title: 'Defaulters',
    canMatch: [permissionGuard],
    data: DESK,
    loadComponent: () => import('./pages/defaulters.page').then((m) => m.DefaultersPage),
  },
  { path: 'setup', pathMatch: 'full', redirectTo: 'setup/structures' },
  {
    path: 'setup/structures',
    title: 'Fee structures',
    canMatch: [permissionGuard],
    data: SETUP,
    loadComponent: () => import('./pages/structures.page').then((m) => m.StructuresPage),
  },
  {
    path: 'setup/heads',
    title: 'Fee heads',
    canMatch: [permissionGuard],
    data: SETUP,
    loadComponent: () => import('./pages/heads.page').then((m) => m.HeadsPage),
  },
  {
    path: 'setup/discount-types',
    title: 'Discount types',
    canMatch: [permissionGuard],
    data: SETUP,
    loadComponent: () => import('./pages/discount-types.page').then((m) => m.DiscountTypesPage),
  },
  {
    path: 'discounts',
    title: 'Student discounts',
    canMatch: [permissionGuard],
    data: { permissions: ['fees.discount.create', 'fees.discount.approve', 'fees.invoice.view'] },
    loadComponent: () =>
      import('./pages/student-discounts.page').then((m) => m.StudentDiscountsPage),
  },
];

export default routes;
