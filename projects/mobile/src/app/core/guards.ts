import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { Session } from './session';

/** Signed-in families only; everyone else goes to sign-in. */
export const signedIn: CanMatchFn = () =>
  inject(Session).signedIn() || inject(Router).createUrlTree(['/login']);

/** The sign-in page is for signed-out people. */
export const signedOut: CanMatchFn = () =>
  !inject(Session).signedIn() || inject(Router).createUrlTree(['/tabs/home']);
