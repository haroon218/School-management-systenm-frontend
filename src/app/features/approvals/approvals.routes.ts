import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { INBOX, MANAGE } from './approvals.perms';

/** `/approvals` — the approvals inbox, all requests, workflows and delegations (H1, API D104). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Approvals',
    canMatch: [permissionGuard],
    data: { permissions: INBOX },
    loadComponent: () => import('./pages/inbox.page').then((m) => m.ApprovalsInboxPage),
  },
  {
    path: 'requests',
    title: 'Approval requests',
    canMatch: [permissionGuard],
    data: { permissions: INBOX },
    loadComponent: () => import('./pages/requests.page').then((m) => m.ApprovalRequestsPage),
  },
  {
    path: 'workflows',
    title: 'Approval workflows',
    canMatch: [permissionGuard],
    data: { permissions: MANAGE },
    loadComponent: () => import('./pages/workflows.page').then((m) => m.ApprovalWorkflowsPage),
  },
  {
    path: 'delegations',
    title: 'Delegations',
    canMatch: [permissionGuard],
    data: { permissions: INBOX },
    loadComponent: () => import('./pages/delegations.page').then((m) => m.DelegationsPage),
  },
];

export default routes;
