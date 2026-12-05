import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { COMPLAINTS, PASSES, VIEW } from './data-access/front-office.perms';

/** `/front-office` opens the visitor log; others land on the first part they may use; families on their complaints. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(VIEW)) return 'visitors';
  if (auth.canAny(PASSES)) return 'gate-passes';
  if (auth.canAny(COMPLAINTS)) return 'complaints';
  return auth.me()?.user_type === 'guardian' ? 'my' : '/forbidden';
}

/** Front office (M20): visitors, gate passes, post and calls (4.5, D063); complaints (4.6, D064). */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'visitors',
    title: 'Visitors',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/visitors.page').then((m) => m.VisitorsPage),
  },
  {
    path: 'gate-passes',
    title: 'Gate passes',
    canMatch: [permissionGuard],
    data: { permissions: PASSES },
    loadComponent: () => import('./pages/gate-passes.page').then((m) => m.GatePassesPage),
  },
  {
    path: 'post',
    title: 'Post & couriers',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/post.page').then((m) => m.PostPage),
  },
  {
    path: 'calls',
    title: 'Phone calls',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/calls.page').then((m) => m.CallsPage),
  },
  {
    path: 'complaints',
    title: 'Complaints',
    canMatch: [permissionGuard],
    data: { permissions: COMPLAINTS },
    loadComponent: () => import('./pages/complaints.page').then((m) => m.ComplaintsPage),
  },
  {
    path: 'complaints/:id',
    title: 'Complaint',
    canMatch: [permissionGuard],
    data: { permissions: COMPLAINTS },
    loadComponent: () => import('./pages/complaint.page').then((m) => m.ComplaintPage),
  },
  // Families: the backend limits these to the complaints they raised; no permission needed.
  {
    path: 'my',
    title: 'My complaints',
    loadComponent: () => import('./pages/my-complaints.page').then((m) => m.MyComplaintsPage),
  },
  {
    path: 'my/:id',
    title: 'Complaint',
    loadComponent: () => import('./pages/my-complaint.page').then((m) => m.MyComplaintPage),
  },
];

export default routes;
