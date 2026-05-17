import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  TaxRateCreatePayload,
  TaxRateDetailDto,
  TaxRateLookupDto,
  TaxRateUpdatePayload,
  TaxRateListItemDto,
  TaxRatesListQuery,
} from '../models/tax-rate.model';
import {
  extractCreatedPublicId,
  normalizeTaxRateDetail,
  normalizeTaxRateLookup,
  normalizePagedTaxRateItems,
} from './tax-rate-dto-normalize';

function toTaxRateCreateBody(p: TaxRateCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Rate: p.rate,
    ApplicationType: p.applicationType ?? 2,
    IsDefault: p.isDefault ?? false,
  };
}

function toTaxRateUpdateBody(p: TaxRateUpdatePayload): Record<string, unknown> {
  return {
    Code: p.code.trim(),
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Rate: p.rate,
    ApplicationType: p.applicationType,
    IsDefault: p.isDefault,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class TaxRatesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/tax-rates` — requires `Core.Tax.View`. */
  listPaged(query: TaxRatesListQuery): Observable<PagedResult<TaxRateListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.sortBy?.trim()) {
      params = params.set('SortBy', query.sortBy.trim());
    }
    if (query.descending !== undefined && query.descending !== null) {
      params = params.set('Descending', String(query.descending));
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.getPaged('tax-rates', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.getPaged('core/tax-rates', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/tax-rates/lookup` — requires `Core.Tax.View`. */
  lookup(includeInactive = false): Observable<TaxRateLookupDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    const path = 'tax-rates/lookup';
    const alt = 'core/tax-rates/lookup';
    return this.http.get<ApiResponse<unknown>>(path, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeTaxRateLookup(row))),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt, { params }).pipe(
            map(unwrapApiResponse),
            map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeTaxRateLookup(row))),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/tax-rates/{publicId}` — requires `Core.Tax.View`. */
  getByPublicId(publicId: string): Observable<TaxRateDetailDto> {
    const path = `tax-rates/${encodeURIComponent(publicId)}`;
    const alt = `core/tax-rates/${encodeURIComponent(publicId)}`;
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeTaxRateDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeTaxRateDetail(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `POST /api/tax-rates` — returns new tax rate public id. */
  create(body: TaxRateCreatePayload): Observable<string> {
    return this.postCreate('tax-rates', body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.postCreate('core/tax-rates', body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `PUT /api/tax-rates/{publicId}` */
  update(publicId: string, body: TaxRateUpdatePayload): Observable<void> {
    return this.putVoid(`tax-rates/${encodeURIComponent(publicId)}`, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.putVoid(`core/tax-rates/${encodeURIComponent(publicId)}`, body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `DELETE /api/tax-rates/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.deleteVoid(`tax-rates/${encodeURIComponent(publicId)}`).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.deleteVoid(`core/tax-rates/${encodeURIComponent(publicId)}`);
        }
        return throwError(() => err);
      }),
    );
  }

  private getPaged(
    path: string,
    params: HttpParams,
  ): Observable<PagedResult<TaxRateListItemDto>> {
    return this.http.get<ApiResponse<PagedResult<unknown>>>(path, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedTaxRateItems(pr) as PagedResult<TaxRateListItemDto>),
    );
  }

  private postCreate(path: string, body: TaxRateCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(path, toTaxRateCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing tax rate id in response', null, null);
        }
        return id;
      }),
    );
  }

  private putVoid(path: string, body: TaxRateUpdatePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, toTaxRateUpdateBody(body)).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }

  private deleteVoid(path: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(path).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
