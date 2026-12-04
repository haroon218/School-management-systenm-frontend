import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

const routes: Routes = [
  {
    path: '',
    title: 'Staff',
    canMatch: [permissionGuard],
    data: { permissions: ['hr.employee.view'] },
    loadComponent: () => import('./pages/staff.page').then((m) => m.StaffPage),
  },
  {
    path: ':id',
    title: 'Staff member',
    canMatch: [permissionGuard],
    data: { permissions: ['hr.employee.view'] },
    loadComponent: () => import('./pages/staff-detail.page').then((m) => m.StaffDetailPage),
  },
];

export default routes;
