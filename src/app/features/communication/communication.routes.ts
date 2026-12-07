import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { LOGS, TEMPLATES, VIEW } from './data-access/comms.perms';

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Notices',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/notices.page').then((m) => m.NoticesPage),
  },
  {
    path: 'notices/:id',
    title: 'Notice',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/notice.page').then((m) => m.NoticePage),
  },
  {
    path: 'templates',
    title: 'Message templates',
    canMatch: [permissionGuard],
    data: { permissions: TEMPLATES },
    loadComponent: () => import('./pages/templates.page').then((m) => m.TemplatesPage),
  },
  {
    path: 'deliveries',
    title: 'Delivery log',
    canMatch: [permissionGuard],
    data: { permissions: LOGS },
    loadComponent: () => import('./pages/deliveries.page').then((m) => m.DeliveriesPage),
  },
];

export default routes;
