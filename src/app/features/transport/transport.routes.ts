import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { BOARD, RIDERS, ROUTES, VIEW } from './data-access/transport.perms';

/** `/transport` opens the routes for anyone who may read them; boarding-only staff land on boarding. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny([...VIEW, ...RIDERS])) return 'routes';
  return auth.canAny(BOARD) ? 'boarding' : '/forbidden';
}

/** Transport (M17): setup (4.3, D061), riders, fee line and boarding (4.4, D062). */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'routes',
    title: 'Transport routes',
    canMatch: [permissionGuard],
    data: { permissions: ROUTES },
    loadComponent: () => import('./pages/routes.page').then((m) => m.RoutesPage),
  },
  {
    path: 'routes/:id',
    title: 'Route',
    canMatch: [permissionGuard],
    data: { permissions: ROUTES },
    loadComponent: () => import('./pages/route.page').then((m) => m.RoutePage),
  },
  {
    path: 'riders',
    title: 'Riders',
    canMatch: [permissionGuard],
    data: { permissions: RIDERS },
    loadComponent: () => import('./pages/riders.page').then((m) => m.RidersPage),
  },
  {
    path: 'boarding',
    title: 'Boarding',
    canMatch: [permissionGuard],
    data: { permissions: BOARD },
    loadComponent: () => import('./pages/boarding.page').then((m) => m.BoardingPage),
  },
  {
    path: 'vehicles',
    title: 'Vehicles',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/vehicles.page').then((m) => m.VehiclesPage),
  },
  {
    path: 'crew',
    title: 'Crew',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/crew.page').then((m) => m.CrewPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Transport',
    loadComponent: () => import('./pages/my-transport.page').then((m) => m.MyTransportPage),
  },
];

export default routes;
