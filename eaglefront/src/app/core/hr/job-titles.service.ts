import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  JobTitleCreatePayload,
  JobTitleDetailDto,
  JobTitleListItemDto,
  JobTitleLookupItemDto,
  JobTitleUpdatePayload,
  JobTitlesListQuery,
} from '../models/job-title.model';
import {
  extractCreatedJobTitlePublicId,
  normalizeJobTitleDetail,
  normalizeJobTitleLookupList,
  normalizePagedJobTitleResult,
} from './job-title-dto-normalize';

function toCreateBody(p: JobTitleCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
  };
  const deptId = p.departmentPublicId?.trim();
  if (deptId) {
    body['DepartmentPublicId'] = deptId;
  }
  return body;
}

function toUpdateBody(p: JobTitleUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
  const deptId = p.departmentPublicId?.trim();
  if (deptId) {
    body['DepartmentPublicId'] = deptId;
  } else {
    body['DepartmentPublicId'] = null;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class JobTitlesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/job-titles';

  listPaged(query: JobTitlesListQuery): Observable<PagedResult<JobTitleListItemDto>> {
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
    const deptId = query.departmentPublicId?.trim();
    if (deptId) {
      params = params.set('DepartmentPublicId', deptId);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedJobTitleResult(raw)),
    );
  }

  lookup(includeInactive = false): Observable<JobTitleLookupItemDto[]> {
    let params = new HttpParams();
    if (includeInactive) {
      params = params.set('IncludeInactive', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeJobTitleLookupList(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<JobTitleDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeJobTitleDetail(raw)));
  }

  create(body: JobTitleCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedJobTitlePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing job title id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: JobTitleUpdatePayload): Observable<void> {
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
