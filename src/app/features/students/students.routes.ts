import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

const routes: Routes = [
  {
    path: '',
    title: 'Students',
    canMatch: [permissionGuard],
    data: { permissions: ['students.student.view'] },
    loadComponent: () => import('./pages/students.page').then((m) => m.StudentsPage),
  },
  {
    path: 'new',
    title: 'Admit a student',
    canMatch: [permissionGuard],
    data: { permissions: ['students.student.create'] },
    loadComponent: () => import('./pages/student-new.page').then((m) => m.StudentNewPage),
  },
  {
    path: ':id',
    title: 'Student',
    canMatch: [permissionGuard],
    data: { permissions: ['students.student.view'] },
    loadComponent: () => import('./pages/student-detail.page').then((m) => m.StudentDetailPage),
  },
];

export default routes;
