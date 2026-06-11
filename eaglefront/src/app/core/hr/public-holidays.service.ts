import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  PublicHolidayCreatePayload,
  PublicHolidayDetailDto,
  PublicHolidayListItemDto,
  PublicHolidayUpdatePayload,
  PublicHolidaysListQuery,
} from '../models/public-holiday.model';
import {
  extractCreatedPublicHolidayPublicId,
  normalizePagedPublicHolidayResult,
  normalizePublicHolidayDetail,
} from './public-holiday-dto-normalize';

function toCreateBody(p: PublicHolidayCreatePayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId?.trim() || null,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    FromDate: p.fromDate,
    ToDate: p.toDate,
    IsPaid: p.isPaid,
    IsActive: p.isActive ?? true,
  };
}

function toUpdateBody(p: PublicHolidayUpdatePayload): Record<string, unknown> {
  return {
    ...toCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class PublicHolidaysService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/public-holidays';

  listPaged(query: PublicHolidaysListQuery): Observable<PagedResult<PublicHolidayListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.branchPublicId?.trim()) {
      params = params.set('BranchPublicId', query.branchPublicId.trim());
    }
    if (query.year) {
      params = params.set('Year', String(query.year));
    }
    if (query.includeInactive) {
      params = params.set('IncludeInactive', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPublicHolidayResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<PublicHolidayDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePublicHolidayDetail(raw)));
  }

  create(body: PublicHolidayCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicHolidayPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing public holiday id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: PublicHolidayUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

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
