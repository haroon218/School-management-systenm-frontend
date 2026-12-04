import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast';
import { toProblem } from './api.models';

/** Set on requests whose errors the caller handles silently: `{ context: new HttpContext().set(SILENT_ERRORS, true) }` */
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);

/**
 * Global safety net: toasts server (5xx), network, 403 and 429 errors.
 * 4xx validation/business errors are left to the calling form/store, which shows them inline.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  if (req.context.get(SILENT_ERRORS)) return next(req);
  return next(req).pipe(
    catchError((err: unknown) => {
      const p = toProblem(err);
      if (p.status === 0) toast.error('Connection problem', p.detail);
      else if (p.status >= 500)
        toast.error('Something went wrong', `Reference: ${p.request_id ?? 'n/a'}`);
      else if (p.status === 403) toast.warning('Not allowed', p.detail);
      else if (p.status === 429)
        toast.warning('Slow down', 'Too many requests. Try again shortly.');
      return throwError(() => err);
    }),
  );
};
