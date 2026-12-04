import { Routes } from '@angular/router';

/** `/notices` — everyone's own notices (no permission: the server only returns what was sent to you). */
const routes: Routes = [
  {
    path: '',
    title: 'My notices',
    loadComponent: () => import('./pages/my-notices.page').then((m) => m.MyNoticesPage),
  },
  {
    path: ':id',
    title: 'My notices',
    loadComponent: () => import('./pages/my-notices.page').then((m) => m.MyNoticesPage),
  },
];

export default routes;
