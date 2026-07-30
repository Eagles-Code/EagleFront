import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHotToastConfig } from '@ngxpert/hot-toast';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { localeInterceptor } from './core/interceptors/locale.interceptor';
import { apiBaseUrlInterceptor } from './core/interceptors/api-base-url.interceptor';
import { authErrorInterceptor } from './core/interceptors/auth-error.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHotToastConfig({
      position: 'top-center',
      stacking: 'vertical',
      visibleToasts: 5,
      autoClose: true,
      dismissible: true,
      duration: 4000,
      theme: 'snackbar',
    }),
    provideRouter(routes),
    // No provideClientHydration(): reconciling SSR DOM with reactive forms caused NG0201
    // (NgControlStatus / formControlName injector mismatch). Client re-renders from bootstrap.
    provideHttpClient(
      withInterceptors([apiBaseUrlInterceptor, localeInterceptor, authInterceptor, authErrorInterceptor]),
    ),
  ],
};
