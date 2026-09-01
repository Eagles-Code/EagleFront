import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { unwrapApiResponse, unwrapNullableApiResponse } from '../api/unwrap-api-response';
import { normalizePagedPosShiftResult, normalizeSalesPosShift } from './sales-pos-dto-normalize';
import type {
  OpenPosShiftPayload,
  PosShiftListItemDto,
  PosShiftsListQuery,
  SalesPosShiftDto,
} from './sales-pos.model';

@Injectable({ providedIn: 'root' })
export class SalesPosShiftsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/pos/shifts';

  open(payload: OpenPosShiftPayload): Observable<SalesPosShiftDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/open`, {
        BranchPublicId: payload.branchPublicId,
        branchPublicId: payload.branchPublicId,
        SafePublicId: payload.safePublicId,
        safePublicId: payload.safePublicId,
        WarehousePublicId: payload.warehousePublicId,
        warehousePublicId: payload.warehousePublicId,
        OpeningBalance: payload.openingBalance,
        openingBalance: payload.openingBalance,
      })
      .pipe(map(unwrapNullableApiResponse), map((raw) => normalizeSalesPosShift(raw!)));
  }

  getCurrent(branchPublicId: string): Observable<SalesPosShiftDto | null> {
    const params = new HttpParams().set('branchPublicId', branchPublicId);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/current`, { params }).pipe(
      map((res) => {
        const raw = unwrapNullableApiResponse(res);
        return raw == null ? null : normalizeSalesPosShift(raw);
      }),
    );
  }

  close(shiftPublicId: string): Observable<SalesPosShiftDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(shiftPublicId)}/close`, {})
      .pipe(map(unwrapNullableApiResponse), map((raw) => normalizeSalesPosShift(raw!)));
  }

  listPaged(query: PosShiftsListQuery): Observable<PagedResult<PosShiftListItemDto>> {
    let params = new HttpParams()
      .set('branchPublicId', query.branchPublicId)
      .set('pageNumber', String(query.pageNumber))
      .set('pageSize', String(query.pageSize))
      .set('descending', String(query.descending ?? true));
    if (query.status !== undefined && query.status !== null) {
      params = params.set('status', String(query.status));
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPosShiftResult(raw)),
    );
  }
}
