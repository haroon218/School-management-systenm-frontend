import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';

const SETUP = { permissions: ['fees.setup.view'] };

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const auth = inject(AuthService);
      if (auth.can('fees.invoice.view')) return 'invoices';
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
