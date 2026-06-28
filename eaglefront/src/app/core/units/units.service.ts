import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  UnitCreatePayload,
  UnitDetailDto,
  UnitListItemDto,
  UnitLookupItem,
  UnitUpdatePayload,
  UnitsListQuery,
  UnitsLookupQuery,
} from '../models/unit.model';
import {
  extractCreatedPublicId,
  normalizePagedUnitResult,
  normalizeUnitDetail,
  normalizeUnitLookupList,
} from './unit-dto-normalize';

function toUnitCreateBody(p: UnitCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
  };
}

function toUnitUpdateBody(p: UnitUpdatePayload): Record<string, unknown> {
  return {
    Code: p.code,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class UnitsService {
  private readonly http = inject(HttpClient);

  /** `GET /api/units` — requires `Catalog.Unit.View`. */
  listPaged(query: UnitsListQuery): Observable<PagedResult<UnitListItemDto>> {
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
    return this.http.get<ApiResponse<unknown>>('units', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedUnitResult(raw)),
    );
  }

  /** `GET /api/units/lookup` */
  lookup(query: UnitsLookupQuery = {}): Observable<UnitLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>('units/lookup', { params }).pipe(
      map((res) => normalizeUnitLookupList(extractApiList(res))),
    );
  }

  /** `GET /api/units/{publicId}` */
  getByPublicId(publicId: string): Observable<UnitDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`units/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeUnitDetail(raw)),
    );
  }

  /** `POST /api/units` */
  create(body: UnitCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('units', toUnitCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing unit id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/units/{publicId}` */
  update(publicId: string, body: UnitUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`units/${encodeURIComponent(publicId)}`, toUnitUpdateBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  /** `DELETE /api/units/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`units/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
