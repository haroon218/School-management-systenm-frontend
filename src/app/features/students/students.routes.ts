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
    // The backend gates CSV import on students.student.export (bulk data in/out).
    path: 'import',
    title: 'Import students',
    canMatch: [permissionGuard],
    data: { permissions: ['students.student.export'] },
    loadComponent: () => import('./pages/student-import.page').then((m) => m.StudentImportPage),
  },
  {
    path: 'promotion',
    title: 'Year-end promotion',
    canMatch: [permissionGuard],
    data: { permissions: ['students.promotion.manage'] },
    loadComponent: () => import('./pages/promotion.page').then((m) => m.PromotionPage),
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
