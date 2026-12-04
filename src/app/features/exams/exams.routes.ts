import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { MARKS, SETUP_VIEW, VIEW } from './components/exams-nav';

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Exams',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/exams.page').then((m) => m.ExamsPage),
  },
  {
    path: 'mark-sheets',
    title: 'Mark sheets',
    canMatch: [permissionGuard],
    data: { permissions: MARKS },
    loadComponent: () => import('./pages/sheets.page').then((m) => m.SheetsPage),
  },
  {
    path: 'setup',
    title: 'Grading setup',
    canMatch: [permissionGuard],
    data: { permissions: SETUP_VIEW },
    loadComponent: () => import('./pages/setup.page').then((m) => m.ExamsSetupPage),
  },
  {
    path: 'papers/:paperId/sections/:sectionId',
    title: 'Mark sheet',
    canMatch: [permissionGuard],
    data: { permissions: MARKS },
    loadComponent: () => import('./pages/marks.page').then((m) => m.MarksPage),
  },
  {
    path: ':id',
    title: 'Exam',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/exam.page').then((m) => m.ExamPage),
  },
];

export default routes;
