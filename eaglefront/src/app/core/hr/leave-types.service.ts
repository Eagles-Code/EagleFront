import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  LeaveTypeCreatePayload,
  LeaveTypeDetailDto,
  LeaveTypeListItemDto,
  LeaveTypeLookupItemDto,
  LeaveTypeUpdatePayload,
  LeaveTypesListQuery,
} from '../models/leave-type.model';
import {
  extractCreatedLeaveTypePublicId,
  normalizeLeaveTypeDetail,
  normalizeLeaveTypeLookupList,
  normalizePagedLeaveTypeResult,
} from './leave-type-dto-normalize';

function toCreateBody(p: LeaveTypeCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsPaid: p.isPaid,
    AnnualBalanceDays: p.annualBalanceDays,
    Description: p.description ?? null,
    AllowBalanceCarryover: p.allowBalanceCarryover,
  };
}

function toUpdateBody(p: LeaveTypeUpdatePayload): Record<string, unknown> {
  return {
    ...toCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class LeaveTypesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/leave-types';

  listPaged(query: LeaveTypesListQuery): Observable<PagedResult<LeaveTypeListItemDto>> {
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
      map((raw) => normalizePagedLeaveTypeResult(raw)),
    );
  }

  lookup(includeInactive = false): Observable<LeaveTypeLookupItemDto[]> {
    let params = new HttpParams();
    if (includeInactive) {
      params = params.set('IncludeInactive', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeLeaveTypeLookupList(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<LeaveTypeDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeLeaveTypeDetail(raw)));
  }

  create(body: LeaveTypeCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedLeaveTypePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing leave type id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: LeaveTypeUpdatePayload): Observable<void> {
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
