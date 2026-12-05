import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { HW_VIEW } from './data-access/homework.perms';

/** `/learning` — homework (M11 3.10). */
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
    // Families: guarded by the backend (their own children only), not by a permission.
    path: 'my',
    title: 'My children’s homework',
    loadComponent: () => import('./pages/my-homework.page').then((m) => m.MyHomeworkPage),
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
