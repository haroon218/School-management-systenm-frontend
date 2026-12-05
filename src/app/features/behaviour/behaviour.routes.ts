import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { POINTS, REGISTER } from './data-access/behaviour.perms';

/** `/behaviour` opens the incident register; award-only staff land on points; families on their child. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(REGISTER)) return 'incidents';
  if (auth.canAny(POINTS)) return 'points';
  return auth.me()?.user_type === 'guardian' ? 'my' : '/forbidden';
}

/** Discipline and behaviour points (M21, 4.8, D066). */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'incidents',
    title: 'Incidents',
    canMatch: [permissionGuard],
    data: { permissions: REGISTER },
    loadComponent: () => import('./pages/incidents.page').then((m) => m.IncidentsPage),
  },
  {
    path: 'incidents/:id',
    title: 'Incident',
    canMatch: [permissionGuard],
    data: { permissions: REGISTER },
    loadComponent: () => import('./pages/incident.page').then((m) => m.IncidentPage),
  },
  {
    path: 'points',
    title: 'Behaviour points',
    canMatch: [permissionGuard],
    data: { permissions: POINTS },
    loadComponent: () => import('./pages/points.page').then((m) => m.PointsPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Behaviour',
    loadComponent: () => import('./pages/my-behaviour.page').then((m) => m.MyBehaviourPage),
  },
];

export default routes;
