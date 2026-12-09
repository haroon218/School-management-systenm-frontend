import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import {
  ANY_PAYROLL,
  CLAIM_OWN,
  CLAIM_VIEW,
  LOAN_VIEW,
  OWN,
  RUN_VIEW,
  SALARY_MANAGE,
  SALARY_VIEW,
} from './data-access/payroll.perms';

/** `/payroll` — salary register first, else runs, else your own payslips, else structures. */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Salaries',
    // Falls through (no /forbidden redirect) so setup-only users reach structures.
    canMatch: [() => inject(AuthService).canAny(SALARY_VIEW)],
    loadComponent: () => import('./pages/salaries.page').then((m) => m.SalariesPage),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const auth = inject(AuthService);
      if (auth.canAny(RUN_VIEW)) return '/payroll/runs';
      return auth.canAny(OWN) ? '/payroll/my' : '/payroll/structures';
    },
  },
  {
    path: 'runs',
    title: 'Payroll runs',
    canMatch: [permissionGuard],
    data: { permissions: RUN_VIEW },
    loadComponent: () => import('./pages/runs.page').then((m) => m.RunsPage),
  },
  {
    path: 'runs/:id',
    title: 'Payroll run',
    canMatch: [permissionGuard],
    data: { permissions: RUN_VIEW },
    loadComponent: () => import('./pages/run-detail.page').then((m) => m.RunDetailPage),
  },
  {
    path: 'runs/:id/one-time',
    title: 'One-time pay',
    canMatch: [permissionGuard],
    data: { permissions: RUN_VIEW },
    loadComponent: () => import('./pages/run-adjustments.page').then((m) => m.RunAdjustmentsPage),
  },
  {
    path: 'loans',
    title: 'Loans and advances',
    canMatch: [permissionGuard],
    data: { permissions: LOAN_VIEW },
    loadComponent: () => import('./pages/loans.page').then((m) => m.LoansPage),
  },
  {
    path: 'claims',
    title: 'Expense claims',
    canMatch: [permissionGuard],
    data: { permissions: CLAIM_VIEW },
    loadComponent: () => import('./pages/claims.page').then((m) => m.ClaimsPage),
  },
  {
    path: 'my-claims',
    title: 'My expense claims',
    canMatch: [permissionGuard],
    data: { permissions: CLAIM_OWN },
    loadComponent: () => import('./pages/my-claims.page').then((m) => m.MyClaimsPage),
  },
  {
    path: 'tax',
    title: 'Income tax',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/tax.page').then((m) => m.TaxPage),
  },
  {
    path: 'attendance-rules',
    title: 'Attendance rules',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/attendance-rules.page').then((m) => m.AttendanceRulesPage),
  },
  {
    path: 'payslip-options',
    title: 'Payslip options',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/payslip-options.page').then((m) => m.PayslipOptionsPage),
  },
  {
    path: 'increments',
    title: 'Increments',
    canMatch: [permissionGuard],
    data: { permissions: SALARY_VIEW },
    loadComponent: () => import('./pages/increments.page').then((m) => m.IncrementsPage),
  },
  {
    path: 'increments/new',
    title: 'New increment',
    canMatch: [permissionGuard],
    data: { permissions: SALARY_MANAGE },
    loadComponent: () => import('./pages/increment-new.page').then((m) => m.IncrementNewPage),
  },
  {
    path: 'schemes',
    title: 'Schemes',
    canMatch: [permissionGuard],
    data: { permissions: ANY_PAYROLL },
    loadComponent: () => import('./pages/schemes.page').then((m) => m.SchemesPage),
  },
  {
    path: 'schemes/:id/contributions',
    title: 'Scheme contributions',
    canMatch: [permissionGuard],
    data: { permissions: [...ANY_PAYROLL, ...RUN_VIEW] },
    loadComponent: () =>
      import('./pages/scheme-contributions.page').then((m) => m.SchemeContributionsPage),
  },
  {
    path: 'my',
    title: 'My payslips',
    canMatch: [permissionGuard],
    data: { permissions: OWN },
    loadComponent: () => import('./pages/my-payslips.page').then((m) => m.MyPayslipsPage),
  },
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
