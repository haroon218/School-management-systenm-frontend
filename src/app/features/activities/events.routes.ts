import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { EVENTS_VIEW } from './data-access/activities.perms';

/** School events (M15, 4.10a, D068). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Events',
    canMatch: [permissionGuard],
    data: { permissions: EVENTS_VIEW },
    loadComponent: () => import('./pages/events.page').then((m) => m.EventsPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Events',
    loadComponent: () => import('./pages/my-events.page').then((m) => m.MyEventsPage),
  },
  {
    path: ':id',
    title: 'Event',
    canMatch: [permissionGuard],
    data: { permissions: EVENTS_VIEW },
    loadComponent: () => import('./pages/event.page').then((m) => m.EventPage),
  },
];

export default routes;
