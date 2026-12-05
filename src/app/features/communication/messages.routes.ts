import { Routes } from '@angular/router';

/** `/messages`: the caller's conversations (no permission: the server only returns their own threads). */
const routes: Routes = [
  {
    path: '',
    title: 'Messages',
    loadComponent: () => import('./pages/messages.page').then((m) => m.MessagesPage),
  },
  {
    path: ':id',
    title: 'Messages',
    loadComponent: () => import('./pages/messages.page').then((m) => m.MessagesPage),
  },
];

export default routes;
