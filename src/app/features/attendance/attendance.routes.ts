import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { MARK, STAFF, VIEW } from './data-access/attendance.perms';

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Attendance',
    canMatch: [() => inject(AuthService).canAny(VIEW)],
    loadComponent: () => import('./pages/today.page').then((m) => m.TodayPage),
  },
  // Staff-only users land on the staff register.
  { path: '', pathMatch: 'full', redirectTo: 'staff' },
  {
    path: 'mark',
    title: 'Mark attendance',
    canMatch: [permissionGuard],
    data: { permissions: MARK },
    loadComponent: () => import('./pages/mark.page').then((m) => m.MarkPage),
  },
  {
    path: 'register',
    title: 'Monthly register',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'students/:studentId',
    title: 'Student attendance',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/student.page').then((m) => m.StudentAttendancePage),
  },
  {
    path: 'staff',
    title: 'Staff attendance',
    canMatch: [permissionGuard],
    data: { permissions: STAFF },
    loadComponent: () => import('./pages/staff.page').then((m) => m.StaffAttendancePage),
  },
];

export default routes;
