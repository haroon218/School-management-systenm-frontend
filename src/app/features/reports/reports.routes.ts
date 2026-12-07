import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Reports',
    loadComponent: () => import('./pages/reports.page').then((m) => m.ReportsPage),
  },
  {
    path: ':id',
    title: 'Report',
    loadComponent: () => import('./pages/report-run.page').then((m) => m.ReportRunPage),
  },
] satisfies Routes;
