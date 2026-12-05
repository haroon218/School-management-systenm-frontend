import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { OUTPASSES_VIEW, VIEW, VISITORS_VIEW } from './data-access/hostel.perms';

/** Hostel (M18): hostels, rooms, beds and stays (4.11a, D070); menu, visitors and out-passes (4.11b, D071). */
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
  {
    path: 'visitors',
    title: 'Hostel visitors',
    canMatch: [permissionGuard],
    data: { permissions: VISITORS_VIEW },
    loadComponent: () => import('./pages/visitors.page').then((m) => m.VisitorsPage),
  },
  {
    path: 'outpasses',
    title: 'Out-passes',
    canMatch: [permissionGuard],
    data: { permissions: OUTPASSES_VIEW },
    loadComponent: () => import('./pages/outpasses.page').then((m) => m.OutpassesPage),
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
  {
    path: ':id/menu',
    title: 'Mess menu',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/menu.page').then((m) => m.MenuPage),
  },
];

export default routes;
