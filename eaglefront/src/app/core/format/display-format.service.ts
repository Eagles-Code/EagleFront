import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { I18nService } from '../i18n/i18n.service';
import type { LocaleId } from '../i18n/locale.util';
import {
  decimalStep,
  formatDecimalValue,
  formatIsoDate,
  normalizeDateFormatKey,
  parseDateInputToIso,
  parseWeekStartsOn,
  type DateFormatKey,
} from './display-format.util';

@Injectable({ providedIn: 'root' })
export class DisplayFormatService {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);

  readonly dateFormat = computed((): DateFormatKey => {
    return normalizeDateFormatKey(this.auth.user()?.systemUiPreferences?.dateFormat);
  });

  readonly numberDecimalPlaces = computed((): number => {
    const n = this.auth.user()?.systemUiPreferences?.numberDecimalPlaces;
    if (typeof n === 'number' && n >= 0 && n <= 6) {
      return n;
    }
    return 2;
  });

  readonly weekStartsOn = computed((): number => {
    return parseWeekStartsOn(this.auth.user()?.systemUiPreferences?.weekStartsOn);
  });

  readonly defaultCountryCode = computed((): string => {
    return (this.auth.user()?.systemUiPreferences?.defaultCountryCode ?? '').trim().toUpperCase();
  });

  readonly timeZoneId = computed((): string => {
    return (this.auth.user()?.systemUiPreferences?.timeZoneId ?? 'Africa/Cairo').trim();
  });

  formatDate(iso: string | null | undefined, lang?: LocaleId): string {
    if (!iso?.trim()) {
      return '—';
    }
    const formatted = formatIsoDate(iso, this.dateFormat());
    return formatted || iso;
  }

  parseDateInput(text: string): string | null {
    return parseDateInputToIso(text, this.dateFormat());
  }

  formatDecimal(value: number | null | undefined, lang?: LocaleId): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '—';
    }
    return formatDecimalValue(Number(value), this.numberDecimalPlaces(), lang ?? this.i18n.lang());
  }

  decimalStep(): string {
    return decimalStep(this.numberDecimalPlaces());
  }

  minFractionDigits(): number {
    return this.numberDecimalPlaces();
  }

  maxFractionDigits(): number {
    return this.numberDecimalPlaces();
  }
}
