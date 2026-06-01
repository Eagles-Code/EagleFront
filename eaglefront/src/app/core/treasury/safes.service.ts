import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  SafeCreatePayload,
  SafeDetailDto,
  SafeListItemDto,
  SafeUpdatePayload,
  SafesListQuery,
} from '../models/safe.model';
import {
  extractCreatedPublicId,
  normalizePagedSafeResult,
  normalizeSafeDetail,
} from './safe-dto-normalize';

function toSafeCreateBody(p: SafeCreatePayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    CurrencyPublicId: p.currencyPublicId,
    OpeningBalance: p.openingBalance ?? 0,
    IsMain: p.isMain ?? false,
  };
}

function toSafeUpdateBody(p: SafeUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    BranchPublicId: p.branchPublicId,
    CurrencyPublicId: p.currencyPublicId,
    IsMain: p.isMain,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class SafesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/safes';

  /** `GET /api/treasury/safes` — requires `Treasury.Safe.View`. */
  listPaged(query: SafesListQuery): Observable<PagedResult<SafeListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    const branch = query.branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedSafeResult(raw)),
    );
  }

  /** `GET /api/treasury/safes/{publicId}` */
  getByPublicId(publicId: string): Observable<SafeDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSafeDetail(raw)));
  }

  /** `POST /api/treasury/safes` */
  create(body: SafeCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toSafeCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing safe id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/treasury/safes/{publicId}` */
  update(publicId: string, body: SafeUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toSafeUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  /** `DELETE /api/treasury/safes/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
