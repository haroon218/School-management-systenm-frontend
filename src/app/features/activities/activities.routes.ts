import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { VIEW } from './data-access/activities.perms';

/** Clubs and activities (M15, 4.9, D067). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Activities',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/activities.page').then((m) => m.ActivitiesPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Activities',
    loadComponent: () => import('./pages/my-activities.page').then((m) => m.MyActivitiesPage),
  },
  {
    path: ':id',
    title: 'Activity',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/activity.page').then((m) => m.ActivityPage),
  },
];

export default routes;
