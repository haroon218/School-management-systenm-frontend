import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';

const CONTACT = { permissions: ['school.support.contact'] };

/** `/support` — the school's help desk with Campus OS (5.11, D087). */
const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Help & support',
    canMatch: [permissionGuard],
    data: CONTACT,
    loadComponent: () => import('./pages/support.page').then((m) => m.SupportPage),
  },
  {
    path: ':id',
    title: 'Support ticket',
    canMatch: [permissionGuard],
    data: CONTACT,
    loadComponent: () => import('./pages/support-ticket.page').then((m) => m.SupportTicketPage),
  },
];

export default routes;
