import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import { extractCreatedPublicId } from '../warehouses/warehouse-dto-normalize';
import type {
  InventoryCountLineCreatePayload,
  InventoryCountLineUpdatePayload,
  InventoryCountSessionCreatePayload,
  InventoryCountSessionDetailDto,
  InventoryCountSessionListItemDto,
  InventoryCountSessionUpdatePayload,
  InventoryCountSessionsListQuery,
  InventoryCountSessionsSummaryDto,
  InventoryCountSessionsSummaryQuery,
} from './inventory-count-session.model';
import {
  normalizeInventoryCountSessionDetail,
  normalizeInventoryCountSessionsSummary,
  normalizePagedInventoryCountSessionResult,
} from './inventory-count-session-dto-normalize';

@Injectable({ providedIn: 'root' })
export class InventoryCountSessionsService {
  private readonly http = inject(HttpClient);

  listPaged(query: InventoryCountSessionsListQuery): Observable<PagedResult<InventoryCountSessionListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const wh = query.warehousePublicId?.trim();
    if (wh) {
      params = params.set('WarehousePublicId', wh);
    }
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    const search = query.search?.trim();
    if (search) {
      params = params.set('Search', search);
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>('inventory/count-sessions', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryCountSessionResult(raw)),
    );
  }

  getSummary(query?: InventoryCountSessionsSummaryQuery): Observable<InventoryCountSessionsSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        WarehousePublicId: query.warehousePublicId?.trim(),
        Status: query.status,
        Search: query.search?.trim(),
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>('inventory/count-sessions/summary', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeInventoryCountSessionsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<InventoryCountSessionDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`inventory/count-sessions/${encodeURIComponent(publicId)}`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeInventoryCountSessionDetail(raw)),
      );
  }

  create(payload: InventoryCountSessionCreatePayload): Observable<string> {
    const body = {
      branchPublicId: payload.branchPublicId,
      warehousePublicId: payload.warehousePublicId,
      nameAr: payload.nameAr,
      nameEn: payload.nameEn,
      countDate: payload.countDate,
      BranchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      NameAr: payload.nameAr,
      NameEn: payload.nameEn,
      CountDate: payload.countDate,
    };
    return this.http
      .post<ApiResponse<unknown>>('inventory/count-sessions', body)
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  update(publicId: string, payload: InventoryCountSessionUpdatePayload): Observable<void> {
    const body = {
      nameAr: payload.nameAr,
      nameEn: payload.nameEn,
      countDate: payload.countDate,
      NameAr: payload.nameAr,
      NameEn: payload.nameEn,
      CountDate: payload.countDate,
    };
    return this.http
      .put<ApiResponse<unknown>>(`inventory/count-sessions/${encodeURIComponent(publicId)}`, body)
      .pipe(map(() => undefined));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`inventory/count-sessions/${encodeURIComponent(publicId)}`)
      .pipe(map(() => undefined));
  }

  addLine(sessionPublicId: string, payload: InventoryCountLineCreatePayload): Observable<string> {
    const body: Record<string, unknown> = {
      productPublicId: payload.productPublicId,
      ProductPublicId: payload.productPublicId,
    };
    const variant = payload.productVariantPublicId?.trim();
    if (variant) {
      body['productVariantPublicId'] = variant;
      body['ProductVariantPublicId'] = variant;
    }
    const batch = payload.batchPublicId?.trim();
    if (batch) {
      body['batchPublicId'] = batch;
      body['BatchPublicId'] = batch;
    }
    if (payload.countedQty != null && Number.isFinite(payload.countedQty)) {
      body['countedQty'] = payload.countedQty;
      body['CountedQty'] = payload.countedQty;
    }
    return this.http
      .post<ApiResponse<unknown>>(
        `inventory/count-sessions/${encodeURIComponent(sessionPublicId)}/lines`,
        body,
      )
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  updateLine(
    sessionPublicId: string,
    linePublicId: string,
    payload: InventoryCountLineUpdatePayload,
  ): Observable<void> {
    const qty = payload.countedQty;
    const body: Record<string, unknown> = {
      countedQty: qty,
      CountedQty: qty,
    };
    return this.http
      .put<ApiResponse<unknown>>(
        `inventory/count-sessions/${encodeURIComponent(sessionPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
        body,
      )
      .pipe(map(() => undefined));
  }

  removeLine(sessionPublicId: string, linePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `inventory/count-sessions/${encodeURIComponent(sessionPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
      )
      .pipe(map(() => undefined));
  }

  post(sessionPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`inventory/count-sessions/${encodeURIComponent(sessionPublicId)}/post`, {})
      .pipe(map(() => undefined));
  }
}
