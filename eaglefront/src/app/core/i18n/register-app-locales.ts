import { registerLocaleData } from '@angular/common';
import localeArEg from '@angular/common/locales/ar-EG';
import localeEnUs from '@angular/common/locales/en';

/** Required for DatePipe / DecimalPipe with explicit `ar-EG` / `en-US` locales. */
export function registerAppLocales(): void {
  registerLocaleData(localeArEg, 'ar-EG');
  registerLocaleData(localeEnUs, 'en-US');
}
