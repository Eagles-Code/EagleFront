import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizePagedInventorySerialResult,
  normalizeSerialTimeline,
} from './inventory-serial-dto-normalize';
import type {
  InventorySerialListItemDto,
  InventorySerialsListQuery,
  SerialInventoryTimelineItemDto,
} from './inventory-serial.model';

@Injectable({ providedIn: 'root' })
export class InventorySerialsService {
  private readonly http = inject(HttpClient);

  /** `GET /api/inventory/serials` — read-only `InventorySerials` ledger (08-INVENTORY §7). */
  listPaged(query: InventorySerialsListQuery): Observable<PagedResult<InventorySerialListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const wh = query.warehousePublicId?.trim();
    if (wh) {
      params = params.set('WarehousePublicId', wh);
    }
    const prod = query.productPublicId?.trim();
    if (prod) {
      params = params.set('ProductPublicId', prod);
    }
    const sn = query.serialNo?.trim();
    if (sn) {
      params = params.set('SerialNo', sn);
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http.get<ApiResponse<unknown>>('inventory/serials', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventorySerialResult(raw)),
    );
  }

  /** `GET /api/inventory/serials/timeline` — serial journey from warehouse entry through sale and maintenance. */
  getTimeline(
    productPublicId: string,
    serialNo: string,
  ): Observable<SerialInventoryTimelineItemDto[]> {
    const params = new HttpParams()
      .set('ProductPublicId', productPublicId)
      .set('SerialNo', serialNo);
    return this.http.get<ApiResponse<unknown>>('inventory/serials/timeline', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSerialTimeline(raw)),
    );
  }
}
