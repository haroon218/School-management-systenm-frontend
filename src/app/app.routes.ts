import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { environment } from '../environments/environment';
import { AuthService } from './core/auth/auth.service';
import { authGuard, guestGuard, permissionGuard } from './core/auth/guards';
import { ADMIN_NAV, REPORT_PERMISSIONS, navVisible } from './core/nav/nav.config';

/** Every nav item without a real route yet gets a lazy "coming soon" page, so navigation always works. */
const IMPLEMENTED = new Set([
  '/dashboard',
  '/today',
  '/settings',
  '/settings/users',
  '/academics',
  '/students',
  '/staff',
  '/leave',
  '/fees',
  '/payroll',
  '/accounts',
  '/attendance',
  '/timetable',
  '/exams',
  '/approvals',
  '/communication',
  '/messages',
  '/admissions',
  '/documents',
  '/library',
  '/transport',
  '/hostel',
  '/hostel/my',
  '/inventory',
  '/inventory/my',
  '/library/my',
  '/transport/my',
  '/front-office',
  '/front-office/my',
  '/health',
  '/health/my',
  '/behaviour',
  '/behaviour/my',
  '/activities',
  '/activities/my',
  '/events',
  '/events/my',
  '/achievements',
  '/achievements/my',
  '/house-points',
  '/learning',
  '/learning/my',
  '/platform',
  '/platform/tenants',
  '/platform/announcements',
  '/platform/support',
  '/support',
  '/reports',
]);
const roadmapRoutes: Routes = ADMIN_NAV.flatMap((s) => s.items)
  .filter((i) => !IMPLEMENTED.has(i.link))
  .map((i) => ({
    path: i.link.slice(1),
    title: i.label,
    data: { title: i.label, permissions: i.permissions ?? [] },
    canMatch: [permissionGuard],
    loadComponent: () => import('./features/system/coming-soon.page').then((m) => m.ComingSoonPage),
  }));

/** First nav link the signed-in user holds a permission for. */
function homeRedirect(): string {
  const auth = inject(AuthService);
  const type = auth.me()?.user_type;
  const first = ADMIN_NAV.flatMap((s) => s.items).find((i) =>
    navVisible(i, type, (p) => auth.canAny(p), auth.me()?.tenant?.modules),
  );
  return first?.link ?? '/forbidden';
}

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
    // Public: the platform console's support tab (5.10, D086). Never guarded: it must not reuse the
    // browser's (the admin's) session.
    path: 'impersonate',
    title: 'Support view',
    loadComponent: () =>
      import('./features/auth/pages/impersonate.page').then((m) => m.ImpersonatePage),
  },
  {
    path: 'impersonate/ended',
    title: 'Support view ended',
    data: { ended: true },
    loadComponent: () =>
      import('./features/auth/pages/impersonate.page').then((m) => m.ImpersonatePage),
  },
  {
    // Public on purpose (no guestGuard): the emailed link must work even inside a signed-in browser.
    path: 'reset-password',
    title: 'Reset password',
    loadComponent: () =>
      import('./features/auth/pages/reset-password.page').then((m) => m.ResetPasswordPage),
  },
  {
    // Public: the invite email links here; works signed in or out (accepting signs you in).
    path: 'accept-invite',
    title: 'Accept invite',
    loadComponent: () =>
      import('./features/auth/pages/accept-invite.page').then((m) => m.AcceptInvitePage),
  },
  {
    // Public online application form (no sign-in); works signed in or out.
    path: 'apply/:school/:branch',
    title: 'Apply for admission',
    loadComponent: () => import('./features/admissions/pages/apply.page').then((m) => m.ApplyPage),
  },
  {
    // Public admit card check (the QR code on every admit card links here, E4).
    path: 'verify-admit/:school/:code',
    title: 'Check an admit card',
    loadComponent: () =>
      import('./features/exams/pages/verify-admit.page').then((m) => m.VerifyAdmitPage),
  },
  {
    // Public certificate verification (the QR code on every certificate links here).
    path: 'verify/:school/:code',
    title: 'Verify a certificate',
    loadComponent: () => import('./features/documents/pages/verify.page').then((m) => m.VerifyPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./core/layout/shell').then((m) => m.Shell),
    children: [
      // Land on the first page this user may open (a teacher without dashboard access must not hit /forbidden).
      { path: '', pathMatch: 'full', redirectTo: homeRedirect },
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
      {
        path: 'today',
        title: 'My day',
        canMatch: [permissionGuard],
        data: { permissions: ['reports.dashboard.teacher'] },
        loadComponent: () =>
          import('./features/dashboard/pages/teacher-day.page').then((m) => m.TeacherDayPage),
      },
      // Two lazy /settings entries: school setup (M02) first, then users/roles/audit (M01). A URL the first
      // one's children don't match falls through to the second.
      {
        path: 'settings',
        loadChildren: () => import('./features/settings/settings.routes'),
      },
      {
        path: 'settings',
        loadChildren: () => import('./features/iam/iam.routes'),
      },
      {
        path: 'students',
        loadChildren: () => import('./features/students/students.routes'),
      },
      {
        path: 'staff',
        loadChildren: () => import('./features/staff/staff.routes'),
      },
      {
        path: 'leave',
        loadChildren: () => import('./features/leave/leave.routes'),
      },
      {
        path: 'payroll',
        loadChildren: () => import('./features/payroll/payroll.routes'),
      },
      {
        path: 'learning',
        loadChildren: () => import('./features/learning/learning.routes'),
      },
      {
        path: 'platform',
        loadChildren: () => import('./features/platform/platform.routes'),
      },
      {
        path: 'support',
        loadChildren: () => import('./features/support/support.routes'),
      },
      {
        path: 'reports',
        canMatch: [permissionGuard],
        data: { permissions: REPORT_PERMISSIONS },
        loadChildren: () => import('./features/reports/reports.routes'),
      },
      {
        path: 'accounts',
        loadChildren: () => import('./features/accounts/accounts.routes'),
      },
      {
        path: 'fees',
        loadChildren: () => import('./features/fees/fees.routes'),
      },
      {
        path: 'academics',
        loadChildren: () => import('./features/academics/academics.routes'),
      },
      {
        path: 'attendance',
        loadChildren: () => import('./features/attendance/attendance.routes'),
      },
      {
        path: 'timetable',
        loadChildren: () => import('./features/timetable/timetable.routes'),
      },
      {
        path: 'exams',
        loadChildren: () => import('./features/exams/exams.routes'),
      },
      {
        path: 'approvals',
        loadChildren: () => import('./features/approvals/approvals.routes'),
      },
      {
        path: 'admissions',
        loadChildren: () => import('./features/admissions/admissions.routes'),
      },
      {
        path: 'documents',
        loadChildren: () => import('./features/documents/documents.routes'),
      },
      {
        path: 'library',
        loadChildren: () => import('./features/library/library.routes'),
      },
      {
        path: 'transport',
        loadChildren: () => import('./features/transport/transport.routes'),
      },
      {
        path: 'hostel',
        loadChildren: () => import('./features/hostel/hostel.routes'),
      },
      {
        path: 'inventory',
        loadChildren: () => import('./features/inventory/inventory.routes'),
      },
      {
        path: 'front-office',
        loadChildren: () => import('./features/front-office/front-office.routes'),
      },
      {
        path: 'health',
        loadChildren: () => import('./features/health/health.routes'),
      },
      {
        path: 'behaviour',
        loadChildren: () => import('./features/behaviour/behaviour.routes'),
      },
      {
        path: 'activities',
        loadChildren: () => import('./features/activities/activities.routes'),
      },
      {
        path: 'events',
        loadChildren: () => import('./features/activities/events.routes'),
      },
      {
        path: 'achievements',
        loadChildren: () => import('./features/activities/honours.routes'),
      },
      {
        path: 'house-points',
        loadChildren: () => import('./features/activities/house-points.routes'),
      },
      {
        path: 'communication',
        loadChildren: () => import('./features/communication/communication.routes'),
      },
      {
        path: 'notices',
        loadChildren: () => import('./features/communication/my-notices.routes'),
      },
      {
        path: 'messages',
        loadChildren: () => import('./features/communication/messages.routes'),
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
