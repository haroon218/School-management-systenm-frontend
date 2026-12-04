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
];

export default routes;
