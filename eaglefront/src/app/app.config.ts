import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { localeInterceptor } from './core/interceptors/locale.interceptor';
import { apiBaseUrlInterceptor } from './core/interceptors/api-base-url.interceptor';
import { authErrorInterceptor } from './core/interceptors/auth-error.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // No provideClientHydration(): reconciling SSR DOM with reactive forms caused NG0201
    // (NgControlStatus / formControlName injector mismatch). Client re-renders from bootstrap.
    provideHttpClient(
      withInterceptors([apiBaseUrlInterceptor, localeInterceptor, authInterceptor, authErrorInterceptor]),
    ),
  ],
};
