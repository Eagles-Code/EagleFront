import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  extractCreatedPublicId,
  normalizePagedReorderingRuleResult,
  normalizeReorderingRuleDetail,
} from './reordering-rule-dto-normalize';
import type {
  ReorderingRuleCreatePayload,
  ReorderingRuleDetailDto,
  ReorderingRuleListItemDto,
  ReorderingRuleUpdatePayload,
  ReorderingRulesListQuery,
} from './reordering-rule.model';

function toCreateBody(p: ReorderingRuleCreatePayload): Record<string, unknown> {
  return {
    ProductPublicId: p.productPublicId,
    WarehousePublicId: p.warehousePublicId,
    MinQty: p.minQty,
    MaxQty: p.maxQty,
    TriggerMode: p.triggerMode,
    ActionType: p.actionType,
    IsActive: p.isActive,
  };
}

function toUpdateBody(p: ReorderingRuleUpdatePayload): Record<string, unknown> {
  return {
    PublicId: p.publicId,
    MinQty: p.minQty,
    MaxQty: p.maxQty,
    TriggerMode: p.triggerMode,
    ActionType: p.actionType,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class ReorderingRulesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/reordering-rules';

  listPaged(query: ReorderingRulesListQuery): Observable<PagedResult<ReorderingRuleListItemDto>> {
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
    if (query.productPublicId?.trim()) {
      params = params.set('ProductPublicId', query.productPublicId.trim());
    }
    if (query.warehousePublicId?.trim()) {
      params = params.set('WarehousePublicId', query.warehousePublicId.trim());
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedReorderingRuleResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ReorderingRuleDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeReorderingRuleDetail(raw)),
    );
  }

  create(body: ReorderingRuleCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing reordering rule id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ReorderingRuleUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
