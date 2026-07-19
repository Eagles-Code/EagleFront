import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  WorkCenterCreatePayload,
  WorkCenterDetailDto,
  WorkCenterImportResultDto,
  WorkCenterListItemDto,
  WorkCenterUpdatePayload,
  WorkCentersListQuery,
} from './work-center.model';
import {
  extractCreatedPublicId,
  normalizePagedWorkCenterResult,
  normalizeWorkCenterDetail,
  normalizeWorkCenterImportResult,
} from './work-center-dto-normalize';

function toCreateBody(p: WorkCenterCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    BranchPublicId: p.branchPublicId,
    HourlyLaborRate: p.hourlyLaborRate,
    HourlyOverheadRate: p.hourlyOverheadRate,
    CapacityHoursPerDay: p.capacityHoursPerDay,
    LinkedMaintenanceAssetPublicId: p.linkedMaintenanceAssetPublicId,
    IsActive: p.isActive,
  };
}

function toUpdateBody(p: WorkCenterUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    HourlyLaborRate: p.hourlyLaborRate,
    HourlyOverheadRate: p.hourlyOverheadRate,
    CapacityHoursPerDay: p.capacityHoursPerDay,
    LinkedMaintenanceAssetPublicId: p.linkedMaintenanceAssetPublicId,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class WorkCentersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/work-centers';

  listPaged(query: WorkCentersListQuery): Observable<PagedResult<WorkCenterListItemDto>> {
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
    if (query.branchPublicId?.trim()) {
      params = params.set('BranchPublicId', query.branchPublicId.trim());
    }
    if (query.isActive !== undefined && query.isActive !== null) {
      params = params.set('IsActive', String(query.isActive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedWorkCenterResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<WorkCenterDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeWorkCenterDetail(raw)),
    );
  }

  create(body: WorkCenterCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing work center id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: WorkCenterUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  downloadImportTemplate(): Observable<Blob> {
    return this.http.get(`${this.base}/import/template`, {
      responseType: 'blob',
    });
  }

  importFromFile(branchPublicId: string, file: File): Observable<WorkCenterImportResultDto> {
    const form = new FormData();
    form.append('BranchPublicId', branchPublicId);
    form.append('File', file, file.name);
    return this.http.post<ApiResponse<unknown>>(`${this.base}/import`, form).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeWorkCenterImportResult(raw)),
    );
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
