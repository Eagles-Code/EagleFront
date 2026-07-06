import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';

/** Sends UI locale to the API so validation and business messages are localized. */
export const localeInterceptor: HttpInterceptorFn = (req, next) => {
  const i18n = inject(I18nService);
  const acceptLanguage = i18n.lang() === 'en' ? 'en' : 'ar-EG';
  return next(
    req.clone({
      setHeaders: { 'Accept-Language': acceptLanguage },
    }),
  );
};
