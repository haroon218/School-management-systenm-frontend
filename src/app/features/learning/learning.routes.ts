import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { CONTENT_VIEW, HW_VIEW } from './data-access/homework.perms';

/** `/learning` — homework (3.10), study materials and quizzes (3.11). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Homework',
    canMatch: [permissionGuard],
    data: { permissions: HW_VIEW },
    loadComponent: () => import('./pages/homework.page').then((m) => m.HomeworkPage),
  },
  {
    path: 'materials',
    title: 'Study materials',
    canMatch: [permissionGuard],
    data: { permissions: CONTENT_VIEW },
    loadComponent: () => import('./pages/materials.page').then((m) => m.MaterialsPage),
  },
  {
    path: 'quizzes',
    title: 'Quizzes',
    canMatch: [permissionGuard],
    data: { permissions: CONTENT_VIEW },
    loadComponent: () => import('./pages/quizzes.page').then((m) => m.QuizzesPage),
  },
  {
    path: 'quizzes/:id',
    title: 'Quiz',
    canMatch: [permissionGuard],
    data: { permissions: CONTENT_VIEW },
    loadComponent: () => import('./pages/quiz.page').then((m) => m.QuizPage),
  },
  // Families: the backend limits these to their own children; no permission needed.
  {
    path: 'my',
    title: 'My children’s homework',
    loadComponent: () => import('./pages/my-homework.page').then((m) => m.MyHomeworkPage),
  },
  {
    path: 'my/materials',
    title: 'Study materials',
    loadComponent: () => import('./pages/my-materials.page').then((m) => m.MyMaterialsPage),
  },
  {
    path: 'my/quizzes',
    title: 'Quizzes',
    loadComponent: () => import('./pages/my-quizzes.page').then((m) => m.MyQuizzesPage),
  },
  {
    path: 'my/quizzes/:id',
    title: 'Quiz',
    loadComponent: () => import('./pages/take-quiz.page').then((m) => m.TakeQuizPage),
  },
  {
    path: ':id',
    title: 'Homework',
    canMatch: [permissionGuard],
    data: { permissions: HW_VIEW },
    loadComponent: () => import('./pages/homework-detail.page').then((m) => m.HomeworkDetailPage),
  },
];
export default routes;
