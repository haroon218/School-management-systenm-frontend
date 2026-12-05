import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { ANY_PAYROLL, SALARY_VIEW } from './components/payroll-nav';

/** `/payroll` — salary register first; setup-only users (no salary access) land on structures. */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Salaries',
    // Falls through (no /forbidden redirect) so setup-only users reach structures.
    canMatch: [() => inject(AuthService).canAny(SALARY_VIEW)],
    loadComponent: () => import('./pages/salaries.page').then((m) => m.SalariesPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'structures' },
  {
    path: 'employees/:id',
    title: 'Salary',
    canMatch: [permissionGuard],
    data: { permissions: SALARY_VIEW },
    loadComponent: () => import('./pages/employee-salary.page').then((m) => m.EmployeeSalaryPage),
  },
  {
    path: 'structures',
    title: 'Salary structures',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/structures.page').then((m) => m.StructuresPage),
  },
  {
    path: 'components',
    title: 'Salary components',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/components.page').then((m) => m.ComponentsPage),
  },
];

export default routes;
