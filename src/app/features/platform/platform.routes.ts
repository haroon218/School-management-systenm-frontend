import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

const VIEW = { permissions: ['platform.tenant.view'] };

/** `/platform` — the platform console (5.5, D080): only platform-admin sessions hold platform.* permissions. */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Platform overview',
    canMatch: [permissionGuard],
    data: VIEW,
    loadComponent: () =>
      import('./pages/platform-overview.page').then((m) => m.PlatformOverviewPage),
  },
  {
    path: 'tenants',
    title: 'Schools',
    canMatch: [permissionGuard],
    data: VIEW,
    loadComponent: () => import('./pages/platform-tenants.page').then((m) => m.PlatformTenantsPage),
  },
  {
    path: 'tenants/:id',
    title: 'School',
    canMatch: [permissionGuard],
    data: VIEW,
    loadComponent: () => import('./pages/platform-tenant.page').then((m) => m.PlatformTenantPage),
  },
  {
    path: 'announcements',
    title: 'Announcements',
    canMatch: [permissionGuard],
    data: { permissions: ['platform.announcement.manage'] },
    loadComponent: () =>
      import('./pages/platform-announcements.page').then((m) => m.PlatformAnnouncementsPage),
  },
  {
    path: 'support',
    title: 'Support inbox',
    canMatch: [permissionGuard],
    data: { permissions: ['platform.support.manage'] },
    loadComponent: () => import('./pages/platform-support.page').then((m) => m.PlatformSupportPage),
  },
  {
    path: 'support/:id',
    title: 'Support ticket',
    canMatch: [permissionGuard],
    data: { permissions: ['platform.support.manage'] },
    loadComponent: () =>
      import('./pages/platform-support-ticket.page').then((m) => m.PlatformSupportTicketPage),
  },
];

export default routes;
