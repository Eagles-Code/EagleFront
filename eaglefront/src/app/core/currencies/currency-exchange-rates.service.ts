import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { CurrencyExchangeRateLookupItem } from '../models/currency-exchange-rate.model';

function normalizeLookupItem(raw: unknown): CurrencyExchangeRateLookupItem {
  const row = raw as Record<string, unknown>;
  return {
    publicId: String(row['publicId'] ?? row['PublicId'] ?? ''),
    currencyPublicId: String(row['currencyPublicId'] ?? row['CurrencyPublicId'] ?? ''),
    currencyCode: String(row['currencyCode'] ?? row['CurrencyCode'] ?? ''),
    rateDate: String(row['rateDate'] ?? row['RateDate'] ?? ''),
    rate: Number(row['rate'] ?? row['Rate'] ?? 0),
  };
}

@Injectable({ providedIn: 'root' })
export class CurrencyExchangeRatesService {
  private readonly http = inject(HttpClient);

  lookup(currencyPublicId: string, take = 500): Observable<CurrencyExchangeRateLookupItem[]> {
    return this.http
      .get<ApiResponse<unknown>>('currency-exchange-rates/lookup', {
        params: {
          currencyPublicId,
          take: String(take),
        },
      })
      .pipe(map((res) => extractApiList<unknown>(res).map((row) => normalizeLookupItem(row))));
  }

  resolveRateForDate(
    rates: readonly CurrencyExchangeRateLookupItem[],
    entryDate: string,
  ): number | null {
    if (rates.length === 0) {
      return null;
    }
    const target = entryDate.trim().slice(0, 10);
    if (!target) {
      return rates[0]?.rate ?? null;
    }
    const sorted = [...rates].sort((a, b) => b.rateDate.localeCompare(a.rateDate));
    const match = sorted.find((r) => r.rateDate.slice(0, 10) <= target);
    return match?.rate ?? sorted[sorted.length - 1]?.rate ?? null;
  }
}
