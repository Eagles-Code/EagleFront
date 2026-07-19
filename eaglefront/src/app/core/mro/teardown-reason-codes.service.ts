import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  TeardownReasonCodeCreatePayload,
  TeardownReasonCodeDetailDto,
  TeardownReasonCodeListItemDto,
  TeardownReasonCodeLookupItemDto,
  TeardownReasonCodeUpdatePayload,
  TeardownReasonCodesListQuery,
} from './teardown-reason-code.model';
import {
  extractCreatedTeardownReasonCodePublicId,
  normalizePagedTeardownReasonCodeResult,
  normalizeTeardownReasonCodeDetail,
  normalizeTeardownReasonCodeLookupList,
} from './teardown-reason-code-dto-normalize';

function toCreateBody(p: TeardownReasonCodeCreatePayload): Record<string, unknown> {
  return {
    Code: p.code,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description ?? null,
  };
}

function toUpdateBody(p: TeardownReasonCodeUpdatePayload): Record<string, unknown> {
  return {
    ...toCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class TeardownReasonCodesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'mro/teardown-reason-codes';

  listPaged(query: TeardownReasonCodesListQuery): Observable<PagedResult<TeardownReasonCodeListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedTeardownReasonCodeResult(raw)),
    );
  }

  lookup(includeInactive = false): Observable<TeardownReasonCodeLookupItemDto[]> {
    let params = new HttpParams();
    if (includeInactive) {
      params = params.set('IncludeInactive', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeTeardownReasonCodeLookupList(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<TeardownReasonCodeDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTeardownReasonCodeDetail(raw)));
  }

  create(body: TeardownReasonCodeCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedTeardownReasonCodePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing teardown reason code id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: TeardownReasonCodeUpdatePayload): Observable<void> {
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
