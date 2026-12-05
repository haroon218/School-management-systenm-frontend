import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { VIEW } from './data-access/hostel.perms';

/** Hostel (M18): hostels, rooms, beds and stays (4.11a, D070). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Hostel',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/hostels.page').then((m) => m.HostelsPage),
  },
  {
    path: 'residents',
    title: 'Hostel residents',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/residents.page').then((m) => m.ResidentsPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Hostel',
    loadComponent: () => import('./pages/my-hostel.page').then((m) => m.MyHostelPage),
  },
  {
    path: ':id',
    title: 'Hostel',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/hostel.page').then((m) => m.HostelPage),
  },
];

export default routes;
