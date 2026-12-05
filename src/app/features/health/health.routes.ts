import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { ALERTS, LOG, VIEW } from './data-access/health.perms';

/** `/health` opens the infirmary log; others land on the alert list; families on their child's record. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(LOG)) return 'infirmary';
  if (auth.canAny(ALERTS)) return 'alerts';
  return auth.me()?.user_type === 'guardian' ? 'my' : '/forbidden';
}

/** Student health (M21, 4.7, D065). */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'infirmary',
    title: 'Infirmary',
    canMatch: [permissionGuard],
    data: { permissions: LOG },
    loadComponent: () => import('./pages/infirmary.page').then((m) => m.InfirmaryPage),
  },
  {
    path: 'alerts',
    title: 'Allergies & conditions',
    canMatch: [permissionGuard],
    data: { permissions: ALERTS },
    loadComponent: () => import('./pages/alerts.page').then((m) => m.AlertsPage),
  },
  {
    path: 'students/:id',
    title: 'Health record',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/student-health.page').then((m) => m.StudentHealthPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Health',
    loadComponent: () => import('./pages/my-health.page').then((m) => m.MyHealthPage),
  },
];

export default routes;
