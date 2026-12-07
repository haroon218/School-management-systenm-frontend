import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { DESIGN, ISSUE, VIEW } from './data-access/documents.perms';

/** `/documents` lands on the register, or on templates for people who only design them. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(VIEW)) return 'issued';
  return auth.canAny(DESIGN) ? 'templates' : '/forbidden';
}

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'issued',
    title: 'Certificates',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'issued/:id',
    title: 'Certificate',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/certificate.page').then((m) => m.CertificatePage),
  },
  {
    path: 'templates',
    title: 'Certificate templates',
    canMatch: [permissionGuard],
    data: { permissions: [...DESIGN, ...ISSUE] },
    loadComponent: () => import('./pages/templates.page').then((m) => m.TemplatesPage),
  },
  {
    path: 'templates/:id',
    title: 'Template designer',
    canMatch: [permissionGuard],
    data: { permissions: DESIGN },
    loadComponent: () => import('./pages/template.page').then((m) => m.TemplatePage),
  },
];

export default routes;
