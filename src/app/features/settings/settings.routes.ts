import type { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { SETTINGS_PERMISSIONS } from './settings.sections';

/**
 * Mounted under /settings (see app.routes.ts). Users, roles and the audit log live in features/iam and are
 * mounted as a second /settings entry; URLs that don't match here fall through to it.
 */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Settings',
    canMatch: [permissionGuard],
    data: { permissions: SETTINGS_PERMISSIONS },
    loadComponent: () => import('./pages/settings-hub.page').then((m) => m.SettingsHubPage),
  },
  {
    path: 'school',
    title: 'School profile',
    canMatch: [permissionGuard],
    data: { permissions: ['school.profile.update'] },
    loadComponent: () => import('./pages/school-profile.page').then((m) => m.SchoolProfilePage),
  },
  {
    path: 'subscription',
    title: 'Plan & billing',
    canMatch: [permissionGuard],
    data: { permissions: ['school.subscription.view'] },
    loadComponent: () => import('./pages/subscription.page').then((m) => m.SubscriptionPage),
  },
  {
    path: 'branches',
    title: 'Branches',
    canMatch: [permissionGuard],
    data: { permissions: ['school.branch.view'] },
    loadComponent: () => import('./pages/branches.page').then((m) => m.BranchesPage),
  },
  {
    path: 'academic-years',
    title: 'Academic years',
    canMatch: [permissionGuard],
    data: { permissions: ['school.academic_year.view'] },
    loadComponent: () => import('./pages/academic-years.page').then((m) => m.AcademicYearsPage),
  },
  {
    path: 'calendar',
    title: 'Calendar',
    canMatch: [permissionGuard],
    data: { permissions: ['school.calendar.manage'] },
    loadComponent: () => import('./pages/calendar.page').then((m) => m.CalendarPage),
  },
  {
    path: 'infrastructure',
    title: 'Infrastructure',
    canMatch: [permissionGuard],
    data: { permissions: ['school.infrastructure.manage'] },
    loadComponent: () => import('./pages/infrastructure.page').then((m) => m.InfrastructurePage),
  },
  {
    path: 'preferences',
    title: 'Preferences',
    canMatch: [permissionGuard],
    data: { permissions: ['school.settings.manage'] },
    loadComponent: () => import('./pages/preferences.page').then((m) => m.PreferencesPage),
  },
  {
    path: 'custom-fields',
    title: 'Custom fields',
    canMatch: [permissionGuard],
    data: { permissions: ['school.settings.manage'] },
    loadComponent: () => import('./pages/custom-fields.page').then((m) => m.CustomFieldsPage),
  },
];

export default routes;
