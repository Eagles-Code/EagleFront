import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ANONYMOUS_API_RELATIVE_PATHS } from '../constants/api.constants';

function isAnonymousRequest(url: string): boolean {
  return ANONYMOUS_API_RELATIVE_PATHS.some((rel) => url.includes(`/api/${rel}`));
}

export const authErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const injector = inject(Injector);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        !isAnonymousRequest(req.url)
      ) {
        injector.get(AuthService).clearSession();
        void router.navigateByUrl('/login', { replaceUrl: true });
      }
      return throwError(() => err);
    }),
  );
};
