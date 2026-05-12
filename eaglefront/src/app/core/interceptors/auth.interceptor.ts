import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ANONYMOUS_API_RELATIVE_PATHS } from '../constants/api.constants';
import { TokenStore } from '../auth/token-store.service';

function isAnonymousRequest(url: string): boolean {
  return ANONYMOUS_API_RELATIVE_PATHS.some((rel) => url.includes(`/api/${rel}`));
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (isAnonymousRequest(req.url)) {
    return next(req);
  }
  const token = inject(TokenStore).getAccessToken();
  if (!token) {
    return next(req);
  }
  return next(
    req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    }),
  );
};
