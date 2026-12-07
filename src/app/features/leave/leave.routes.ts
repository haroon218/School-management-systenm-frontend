import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { APPLY, MANAGE, STAFF } from './data-access/leave.perms';

/** `/leave` — self-service first; approvers without a staff login land on the queue. */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Leave',
    // Falls through (no /forbidden redirect) so approvers without hr.leave.apply land on the queue.
    canMatch: [() => inject(AuthService).canAny(APPLY)],
    loadComponent: () => import('./pages/my-leave.page').then((m) => m.MyLeavePage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'requests' },
  {
    path: 'requests',
    title: 'Leave requests',
    canMatch: [permissionGuard],
    data: { permissions: STAFF },
    loadComponent: () => import('./pages/requests.page').then((m) => m.LeaveRequestsPage),
  },
  {
    path: 'balances',
    title: 'Leave balances',
    canMatch: [permissionGuard],
    data: { permissions: STAFF },
    loadComponent: () => import('./pages/balances.page').then((m) => m.LeaveBalancesPage),
  },
  {
    path: 'types',
    title: 'Leave types',
    canMatch: [permissionGuard],
    data: { permissions: MANAGE },
    loadComponent: () => import('./pages/types.page').then((m) => m.LeaveTypesPage),
  },
];

export default routes;
