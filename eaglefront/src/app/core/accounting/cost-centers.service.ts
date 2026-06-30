import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  CostCenterCreatePayload,
  CostCenterDetailDto,
  CostCenterLookupDto,
  CostCenterUpdatePayload,
  CostCenterListItemDto,
  CostCentersListQuery,
} from '../models/cost-center.model';
import {
  extractCreatedPublicId,
  normalizeCostCenterDetail,
  normalizeCostCenterLookup,
  normalizePagedCostCenterItems,
} from './cost-center-dto-normalize';

function toCostCenterBody(p: CostCenterCreatePayload | CostCenterUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    ParentCostCenterPublicId: p.parentCostCenterPublicId,
    AnnualBudget: p.annualBudget,
  };
}

@Injectable({ providedIn: 'root' })
export class CostCentersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/cost-centers';

  listPaged(query: CostCentersListQuery): Observable<PagedResult<CostCenterListItemDto>> {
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
    return this.http.get<ApiResponse<PagedResult<unknown>>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedCostCenterItems(pr) as PagedResult<CostCenterListItemDto>),
    );
  }

  lookup(includeInactive = false): Observable<CostCenterLookupDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeCostCenterLookup(row))),
    );
  }

  getByPublicId(publicId: string): Observable<CostCenterDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCostCenterDetail(raw)),
    );
  }

  create(body: CostCenterCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCostCenterBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing cost center id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: CostCenterUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toCostCenterBody(body))
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  private assertSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
