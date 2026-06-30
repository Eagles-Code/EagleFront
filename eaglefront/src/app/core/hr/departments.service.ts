import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  DepartmentCreatePayload,
  DepartmentDetailDto,
  DepartmentListItemDto,
  DepartmentLookupItemDto,
  DepartmentUpdatePayload,
  DepartmentsListQuery,
} from '../models/department.model';
import {
  extractCreatedDepartmentPublicId,
  normalizeDepartmentDetail,
  normalizeDepartmentLookupList,
  normalizePagedDepartmentResult,
} from './department-dto-normalize';

function toCreateBody(p: DepartmentCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
  };
  const branchId = p.branchPublicId?.trim();
  if (branchId) {
    body['BranchPublicId'] = branchId;
  }
  const costCenterId = p.costCenterPublicId?.trim();
  body['CostCenterPublicId'] = costCenterId || null;
  return body;
}

function toUpdateBody(p: DepartmentUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
  const branchId = p.branchPublicId?.trim();
  if (branchId) {
    body['BranchPublicId'] = branchId;
  } else {
    body['BranchPublicId'] = null;
  }
  const costCenterId = p.costCenterPublicId?.trim();
  body['CostCenterPublicId'] = costCenterId || null;
  return body;
}

@Injectable({ providedIn: 'root' })
export class DepartmentsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/departments';

  listPaged(query: DepartmentsListQuery): Observable<PagedResult<DepartmentListItemDto>> {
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
    const branchId = query.branchPublicId?.trim();
    if (branchId) {
      params = params.set('BranchPublicId', branchId);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedDepartmentResult(raw)),
    );
  }

  lookup(includeInactive = false): Observable<DepartmentLookupItemDto[]> {
    let params = new HttpParams();
    if (includeInactive) {
      params = params.set('IncludeInactive', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeDepartmentLookupList(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<DepartmentDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeDepartmentDetail(raw)));
  }

  create(body: DepartmentCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedDepartmentPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing department id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: DepartmentUpdatePayload): Observable<void> {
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
