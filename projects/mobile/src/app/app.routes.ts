import { Routes } from '@angular/router';
import { signedIn, signedOut } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'tabs/home' },
  {
    path: 'login',
    canMatch: [signedOut],
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'tabs',
    canMatch: [signedIn],
    loadComponent: () => import('./pages/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadComponent: () => import('./pages/home.page').then((m) => m.HomePage),
      },
      {
        path: 'notices',
        loadComponent: () => import('./pages/notices.page').then((m) => m.NoticesPage),
      },
      {
        path: 'notices/:id',
        loadComponent: () => import('./pages/notice.page').then((m) => m.NoticePage),
      },
      {
        path: 'more',
        loadComponent: () => import('./pages/more.page').then((m) => m.MorePage),
      },
    ],
  },
  { path: '**', redirectTo: 'tabs/home' },
];
