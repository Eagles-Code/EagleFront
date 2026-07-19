import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizeConfirmTeardownOrderResult,
  normalizePagedTeardownOrders,
  normalizeSerialGenealogyTrace,
  normalizeTeardownOrderDetail,
} from './teardown-order-dto-normalize';
import type {
  AddTeardownLinePayload,
  AllocateTeardownLinePayload,
  ConfirmTeardownOrderResult,
  CreateTeardownOrderDraftPayload,
  ReinstallTeardownLinePayload,
  SerialGenealogyTraceItemDto,
  TeardownOrderDetailDto,
  TeardownOrderListItemDto,
  TeardownOrdersListQuery,
} from './teardown-order.model';

@Injectable({ providedIn: 'root' })
export class TeardownOrdersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'mro/teardown-orders';

  listPaged(query: TeardownOrdersListQuery): Observable<PagedResult<TeardownOrderListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.sortBy?.trim()) params = params.set('SortBy', query.sortBy.trim());
    if (query.descending != null) params = params.set('Descending', String(query.descending));
    if (query.branchPublicId) params = params.set('BranchPublicId', query.branchPublicId);
    if (query.warehousePublicId) params = params.set('WarehousePublicId', query.warehousePublicId);
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.serialNo?.trim()) params = params.set('SerialNo', query.serialNo.trim());
    if (query.fromUtc) params = params.set('FromUtc', query.fromUtc);
    if (query.toUtc) params = params.set('ToUtc', query.toUtc);
    if (query.linkedMaintenanceWorkOrderPublicId) {
      params = params.set('LinkedMaintenanceWorkOrderPublicId', query.linkedMaintenanceWorkOrderPublicId);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedTeardownOrders(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<TeardownOrderDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTeardownOrderDetail(raw)));
  }

  createDraft(payload: CreateTeardownOrderDraftPayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, payload).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        if (typeof raw === 'string') return raw;
        if (raw && typeof raw === 'object') {
          const r = raw as Record<string, unknown>;
          return String(r['publicId'] ?? r['PublicId'] ?? raw);
        }
        return String(raw);
      }),
    );
  }

  addLine(orderPublicId: string, payload: AddTeardownLinePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(orderPublicId)}/lines`, payload)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (typeof raw === 'string') return raw;
          if (raw && typeof raw === 'object') {
            const r = raw as Record<string, unknown>;
            return String(r['publicId'] ?? r['PublicId'] ?? raw);
          }
          return String(raw);
        }),
      );
  }

  confirm(orderPublicId: string): Observable<ConfirmTeardownOrderResult> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(orderPublicId)}/confirm`, {})
      .pipe(map(unwrapApiResponse), map((raw) => normalizeConfirmTeardownOrderResult(raw)));
  }

  allocateLine(
    orderPublicId: string,
    linePublicId: string,
    payload: AllocateTeardownLinePayload,
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(orderPublicId)}/lines/${encodeURIComponent(linePublicId)}/allocate`,
        payload,
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (typeof raw === 'string') return raw;
          if (raw && typeof raw === 'object') {
            const r = raw as Record<string, unknown>;
            return String(r['publicId'] ?? r['PublicId'] ?? raw);
          }
          return String(raw);
        }),
      );
  }

  reinstallLine(
    orderPublicId: string,
    linePublicId: string,
    payload: ReinstallTeardownLinePayload,
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(orderPublicId)}/lines/${encodeURIComponent(linePublicId)}/reinstall`,
        payload,
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (typeof raw === 'string') return raw;
          if (raw && typeof raw === 'object') {
            const r = raw as Record<string, unknown>;
            return String(r['publicId'] ?? r['PublicId'] ?? raw);
          }
          return String(raw);
        }),
      );
  }

  close(orderPublicId: string): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(orderPublicId)}/close`, {})
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (typeof raw === 'string') return raw;
          if (raw && typeof raw === 'object') {
            const r = raw as Record<string, unknown>;
            return String(r['publicId'] ?? r['PublicId'] ?? raw);
          }
          return String(raw);
        }),
      );
  }

  getGenealogy(productPublicId: string, serialNo: string): Observable<SerialGenealogyTraceItemDto[]> {
    const params = new HttpParams()
      .set('productPublicId', productPublicId)
      .set('serialNo', serialNo.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/genealogy`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSerialGenealogyTrace(raw)),
    );
  }
}
