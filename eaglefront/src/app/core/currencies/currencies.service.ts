import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type { CurrencyDetailDto, CurrencyUpdatePayload } from '../models/currency.model';
import { normalizeCurrencyDetail } from './currency-dto-normalize';

function toCurrencyBody(p: CurrencyUpdatePayload): Record<string, unknown> {
  return {
    Code: p.code.trim(),
    NameAr: p.nameAr.trim(),
    NameEn: p.nameEn.trim(),
    Symbol: p.symbol?.trim() || null,
    DecimalPlaces: p.decimalPlaces,
    IsBaseCurrency: p.isBaseCurrency,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class CurrenciesService {
  private readonly http = inject(HttpClient);

  getByPublicId(publicId: string): Observable<CurrencyDetailDto> {
    const path = `currencies/${encodeURIComponent(publicId)}`;
    const alt = `core/currencies/${encodeURIComponent(publicId)}`;
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCurrencyDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeCurrencyDetail(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  update(publicId: string, body: CurrencyUpdatePayload): Observable<void> {
    const path = `currencies/${encodeURIComponent(publicId)}`;
    const alt = `core/currencies/${encodeURIComponent(publicId)}`;
    return this.put(path, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.put(alt, body);
        }
        return throwError(() => err);
      }),
    );
  }

  private put(path: string, body: CurrencyUpdatePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, toCurrencyBody(body)).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
