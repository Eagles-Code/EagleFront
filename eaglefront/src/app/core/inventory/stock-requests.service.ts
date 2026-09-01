import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedStockRequestResult,
  normalizeStockRequestDetail,
  normalizeStockRequestsSummary,
} from './stock-request-dto-normalize';
import type {
  StockRequestDetailDto,
  StockRequestListItemDto,
  StockRequestsListQuery,
  StockRequestsSummaryDto,
  StockRequestsSummaryQuery,
} from './stock-request.model';

export interface StockRequestLineInput {
  productPublicId: string;
  productVariantPublicId?: string | null;
  requestedQty: number;
  notes?: string | null;
  serialNo?: string | null;
}

@Injectable({ providedIn: 'root' })
export class StockRequestsService {
  private readonly http = inject(HttpClient);

  listPaged(query: StockRequestsListQuery): Observable<PagedResult<StockRequestListItemDto>> {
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
    if (query.linkableOnly) {
      params = params.set('LinkableOnly', 'true');
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>('inventory/stock-requests', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedStockRequestResult(raw)),
    );
  }

  getSummary(query?: StockRequestsSummaryQuery): Observable<StockRequestsSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        WarehousePublicId: query.warehousePublicId?.trim(),
        Status: query.status,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>('inventory/stock-requests/summary', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeStockRequestsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<StockRequestDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`inventory/stock-requests/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeStockRequestDetail(raw)));
  }

  create(payload: {
    requestingWarehousePublicId: string;
    supplyingWarehousePublicId: string;
    lines: StockRequestLineInput[];
  }): Observable<string> {
    return this.http
      .post<ApiResponse<string>>('inventory/stock-requests', {
        RequestingWarehousePublicId: payload.requestingWarehousePublicId,
        requestingWarehousePublicId: payload.requestingWarehousePublicId,
        SupplyingWarehousePublicId: payload.supplyingWarehousePublicId,
        supplyingWarehousePublicId: payload.supplyingWarehousePublicId,
        Lines: payload.lines.map((l) => ({
          ProductPublicId: l.productPublicId,
          productPublicId: l.productPublicId,
          ProductVariantPublicId: l.productVariantPublicId,
          productVariantPublicId: l.productVariantPublicId,
          RequestedQty: l.requestedQty,
          requestedQty: l.requestedQty,
          Notes: l.notes,
          notes: l.notes,
          SerialNo: l.serialNo,
          serialNo: l.serialNo,
        })),
        lines: payload.lines,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  submit(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`inventory/stock-requests/${encodeURIComponent(publicId)}/submit`, {})
      .pipe(map(() => undefined));
  }
}
