import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

const view = { permissions: ['academics.structure.view'] };

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'classes' },
  {
    path: 'classes',
    title: 'Classes & sections',
    canMatch: [permissionGuard],
    data: view,
    loadComponent: () => import('./pages/classes.page').then((m) => m.ClassesPage),
  },
  {
    path: 'subjects',
    title: 'Subjects',
    canMatch: [permissionGuard],
    data: view,
    loadComponent: () => import('./pages/subjects.page').then((m) => m.SubjectsPage),
  },
  {
    path: 'curriculum',
    title: 'Curriculum',
    canMatch: [permissionGuard],
    data: view,
    loadComponent: () => import('./pages/curriculum.page').then((m) => m.CurriculumPage),
  },
  {
    path: 'assignments',
    title: 'Teacher assignments',
    canMatch: [permissionGuard],
    data: { permissions: ['academics.assignment.manage'] },
    loadComponent: () => import('./pages/assignments.page').then((m) => m.AssignmentsPage),
  },
];
export default routes;
