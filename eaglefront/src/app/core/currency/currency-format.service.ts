import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, effect, inject } from '@angular/core';
import { take } from 'rxjs';
import { ReportCurrencyService } from '../../features/accounting-reports/report-currency.service';
import { AuthService } from '../auth/auth.service';
import { DisplayFormatService } from '../format/display-format.service';
import { I18nService } from '../i18n/i18n.service';
import { currencyDisplayLabel, formatReportMoney, userDefaultCurrencyCode } from './currency.util';

@Injectable({ providedIn: 'root' })
export class CurrencyFormatService {
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly currencyContext = inject(ReportCurrencyService);
  private readonly displayFormat = inject(DisplayFormatService);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      if (this.auth.user()) {
        this.currencyContext.ensureContext().pipe(take(1)).subscribe();
      }
    });
  }

  /** Registered organization default, then user system preference. */
  defaultCurrencyCode(): string | null {
    return this.currencyContext.defaultCurrencyCode() ?? userDefaultCurrencyCode(this.auth.user());
  }

  defaultCurrencyLabel(): string {
    return currencyDisplayLabel(this.defaultCurrencyCode(), this.i18n.lang());
  }

  /** ISO code for suffix display (e.g. SAR, USD). */
  currencySuffix(currencyCode?: string | null): string {
    return currencyCode?.trim() || this.defaultCurrencyCode() || '';
  }

  format(
    value: number | null | undefined,
    currencyCode?: string | null,
    fractionDigits?: number,
  ): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '—';
    }
    const digits = fractionDigits ?? this.displayFormat.numberDecimalPlaces();
    const code = currencyCode?.trim() || this.defaultCurrencyCode();
    return formatReportMoney(Number(value), this.i18n.lang(), code, digits);
  }

  /** Amount only (no currency symbol) — for views that append suffix separately. */
  formatAmount(value: number | null | undefined, fractionDigits?: number): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '—';
    }
    const digits = fractionDigits ?? this.displayFormat.numberDecimalPlaces();
    return formatReportMoney(Number(value), this.i18n.lang(), null, digits);
  }
}
