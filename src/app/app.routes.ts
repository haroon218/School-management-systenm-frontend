import { Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { authGuard, guestGuard, permissionGuard } from './core/auth/guards';
import { ADMIN_NAV } from './core/nav/nav.config';

/** Every nav item without a real route yet gets a lazy "coming soon" page, so navigation always works. */
const IMPLEMENTED = new Set(['/dashboard']);
const roadmapRoutes: Routes = ADMIN_NAV.flatMap((s) => s.items)
  .filter((i) => !IMPLEMENTED.has(i.link))
  .map((i) => ({
    path: i.link.slice(1),
    title: i.label,
    data: { title: i.label, permissions: i.permissions ?? [] },
    canMatch: [permissionGuard],
    loadComponent: () => import('./features/system/coming-soon.page').then((m) => m.ComingSoonPage),
  }));

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in',
    canMatch: [guestGuard],
    loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'signup',
    title: 'Create your school',
    canMatch: [guestGuard],
    loadComponent: () => import('./features/auth/pages/signup.page').then((m) => m.SignupPage),
  },
  {
    path: 'forgot-password',
    title: 'Forgot password',
    canMatch: [guestGuard],
    loadComponent: () =>
      import('./features/auth/pages/forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    // Public on purpose (no guestGuard): the emailed link must work even inside a signed-in browser.
    path: 'reset-password',
    title: 'Reset password',
    loadComponent: () =>
      import('./features/auth/pages/reset-password.page').then((m) => m.ResetPasswordPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./core/layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard',
        canMatch: [permissionGuard],
        data: { permissions: ['reports.dashboard.view'] },
        loadComponent: () =>
          import('./features/dashboard/pages/admin-dashboard.page').then(
            (m) => m.AdminDashboardPage,
          ),
      },
      ...(environment.production
        ? []
        : [
            {
              path: 'dev/ui-kit',
              title: 'UI Kit',
              loadComponent: () => import('./features/dev/ui-kit.page').then((m) => m.UiKitPage),
            },
          ]),
      ...roadmapRoutes,
      {
        path: 'forbidden',
        title: 'No access',
        data: { kind: 'forbidden' },
        loadComponent: () => import('./features/system/status.page').then((m) => m.StatusPage),
      },
      {
        path: '**',
        title: 'Not found',
        loadComponent: () => import('./features/system/status.page').then((m) => m.StatusPage),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
