import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { HONOURS_VIEW } from './data-access/activities.perms';

/** The house cup (M15, 4.10b, D069). */
const routes: Routes = [
  {
    path: '',
    title: 'House points',
    canMatch: [permissionGuard],
    data: { permissions: HONOURS_VIEW },
    loadComponent: () => import('./pages/house-points.page').then((m) => m.HousePointsPage),
  },
];

export default routes;
