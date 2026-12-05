import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { PASSES, VIEW } from './data-access/front-office.perms';

/** `/front-office` opens the visitor log; gate-pass-only staff land on gate passes. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(VIEW)) return 'visitors';
  return auth.canAny(PASSES) ? 'gate-passes' : '/forbidden';
}

/** Front office (M20, 4.5, D063): visitors, gate passes against the pick-up list, post and calls. */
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
];

export default routes;
