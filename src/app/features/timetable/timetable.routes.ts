import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { SUBS_VIEW, VIEW } from './data-access/timetable.perms';

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Timetable',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/section.page').then((m) => m.SectionTimetablePage),
  },
  {
    path: 'teachers',
    title: 'Teacher timetable',
    canMatch: [permissionGuard],
    data: { permissions: VIEW, kind: 'teacher' },
    loadComponent: () => import('./pages/week.page').then((m) => m.WeekPage),
  },
  {
    path: 'rooms',
    title: 'Room timetable',
    canMatch: [permissionGuard],
    data: { permissions: VIEW, kind: 'room' },
    loadComponent: () => import('./pages/week.page').then((m) => m.WeekPage),
  },
  {
    path: 'limits',
    title: 'Teacher limits',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/teacher-limits.page').then((m) => m.TeacherLimitsPage),
  },
  {
    path: 'substitutions',
    title: 'Substitutions',
    canMatch: [permissionGuard],
    data: { permissions: SUBS_VIEW },
    loadComponent: () => import('./pages/substitutions.page').then((m) => m.SubstitutionsPage),
  },
  {
    path: 'bell-schedules',
    title: 'Bell schedules',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/bell-schedules.page').then((m) => m.BellSchedulesPage),
  },
];

export default routes;
