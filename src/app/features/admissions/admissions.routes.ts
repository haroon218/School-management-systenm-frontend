import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { ENQUIRY, SETUP, VIEW } from './data-access/admissions.perms';

/** `/admissions` lands on applications, or on enquiries / the form for people who only handle those. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(VIEW)) return 'applications';
  if (auth.canAny(ENQUIRY)) return 'enquiries';
  return auth.canAny(SETUP) ? 'form' : '/forbidden';
}

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'enquiries',
    title: 'Enquiries',
    canMatch: [permissionGuard],
    data: { permissions: ENQUIRY },
    loadComponent: () => import('./pages/enquiries.page').then((m) => m.EnquiriesPage),
  },
  {
    path: 'applications',
    title: 'Applications',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/applications.page').then((m) => m.ApplicationsPage),
  },
  {
    path: 'applications/:id',
    title: 'Application',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/application.page').then((m) => m.ApplicationPage),
  },
  {
    path: 'seats',
    title: 'Seats',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/seats.page').then((m) => m.SeatsPage),
  },
  {
    path: 'form',
    title: 'Online form',
    canMatch: [permissionGuard],
    data: { permissions: SETUP },
    loadComponent: () => import('./pages/form.page').then((m) => m.AdmissionFormPage),
  },
];

export default routes;
