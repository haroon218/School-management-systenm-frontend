import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { HONOURS_VIEW } from './data-access/activities.perms';

/** Achievements (M15, 4.10b, D069). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Achievements',
    canMatch: [permissionGuard],
    data: { permissions: HONOURS_VIEW },
    loadComponent: () => import('./pages/achievements.page').then((m) => m.AchievementsPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Achievements',
    loadComponent: () => import('./pages/my-achievements.page').then((m) => m.MyAchievementsPage),
  },
];

export default routes;
