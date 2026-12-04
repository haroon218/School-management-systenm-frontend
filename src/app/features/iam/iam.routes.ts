import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

/** Mounted under /settings (see app.routes.ts). */
const routes: Routes = [
  {
    path: 'users',
    title: 'Users',
    canMatch: [permissionGuard],
    data: { permissions: ['iam.user.view'] },
    loadComponent: () => import('./pages/users.page').then((m) => m.UsersPage),
  },
  {
    path: 'roles',
    title: 'Roles & permissions',
    canMatch: [permissionGuard],
    data: { permissions: ['iam.role.view'] },
    loadComponent: () => import('./pages/roles.page').then((m) => m.RolesPage),
  },
  {
    path: 'audit-log',
    title: 'Audit log',
    canMatch: [permissionGuard],
    data: { permissions: ['iam.audit.view'] },
    loadComponent: () => import('./pages/audit-log.page').then((m) => m.AuditLogPage),
  },
];

export default routes;
