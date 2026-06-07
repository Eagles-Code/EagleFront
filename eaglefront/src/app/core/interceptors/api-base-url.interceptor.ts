import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Prefixes relative URLs with `{apiBaseUrl}/api/`. */
export const apiBaseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.startsWith('http://') || req.url.startsWith('https://')) {
    return next(req);
  }
  const base = environment.apiBaseUrl.replace(/\/$/, '');
  const path = req.url.replace(/^\//, '');
  const url = base ? `${base}/api/${path}` : `/api/${path}`;
  return next(req.clone({ url }));
};
