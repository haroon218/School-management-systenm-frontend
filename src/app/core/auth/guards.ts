import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Only signed-in users. Redirects to /login?returnUrl=… */
export const authGuard: CanMatchFn = (_route, segments) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) return true;
  const returnUrl = '/' + segments.map((s) => s.path).join('/');
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl } });
};

/** Only signed-out users (login / signup pages). */
export const guestGuard: CanMatchFn = () =>
  inject(AuthService).isAuthenticated() ? inject(Router).createUrlTree(['/']) : true;

/**
 * Route needs ANY of `data.permissions`.
 *   { path: 'fees', canMatch: [permissionGuard], data: { permissions: ['fees.invoice.view'] }, loadChildren: … }
 */
export const permissionGuard: CanMatchFn = (route) => {
  const perms = (route.data?.['permissions'] as string[] | undefined) ?? [];
  return inject(AuthService).canAny(perms) ? true : inject(Router).createUrlTree(['/forbidden']);
};
