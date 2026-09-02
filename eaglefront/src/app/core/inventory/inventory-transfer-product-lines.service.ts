import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  InventoryTransferProductLineListItemDto,
  InventoryTransferProductLinesListQuery,
  PendingTransferReceiptLinesQuery,
} from './inventory-transfer-product-line.model';
import { normalizePagedInventoryTransferProductLineResult } from './inventory-transfer-product-line-dto-normalize';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferFulfillmentStatusValue,
} from './inventory-transfer.model';

const PENDING_RECEIPT_PAGE_SIZE = 200;

@Injectable({ providedIn: 'root' })
export class InventoryTransferProductLinesService {
  private readonly http = inject(HttpClient);

  listPaged(
    query: InventoryTransferProductLinesListQuery,
  ): Observable<PagedResult<InventoryTransferProductLineListItemDto>> {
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
    const from = query.fromUtc?.trim();
    if (from) {
      params = params.set('FromUtc', from);
    }
    const to = query.toUtc?.trim();
    if (to) {
      params = params.set('ToUtc', to);
    }
    const search = query.search?.trim();
    if (search) {
      params = params.set('Search', search);
    }
    const product = query.productPublicId?.trim();
    if (product) {
      params = params.set('ProductPublicId', product);
    }
    return this.http.get<ApiResponse<unknown>>('inventory/transfers/product-lines', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryTransferProductLineResult(raw)),
    );
  }

  listAllPendingReceiptLines(
    query: PendingTransferReceiptLinesQuery,
  ): Observable<InventoryTransferProductLineListItemDto[]> {
    const statuses: InventoryTransferFulfillmentStatusValue[] = [
      InventoryTransferFulfillmentStatus.InTransit,
      InventoryTransferFulfillmentStatus.PartiallyReceived,
    ];
    return forkJoin(
      statuses.map((status) =>
        this.fetchAllPages({
          pageSize: PENDING_RECEIPT_PAGE_SIZE,
          warehousePublicId: query.warehousePublicId,
          status,
        }),
      ),
    ).pipe(map((results) => results.flat().filter((line) => line.remainingQty > 0)));
  }

  private fetchAllPages(
    query: Omit<InventoryTransferProductLinesListQuery, 'pageNumber'>,
  ): Observable<InventoryTransferProductLineListItemDto[]> {
    return this.listPaged({ ...query, pageNumber: 1 }).pipe(
      switchMap((first) => {
        const pages = first.totalPages ?? 0;
        if (pages <= 1) {
          return of(first.items ?? []);
        }
        const rest = Array.from({ length: pages - 1 }, (_, i) =>
          this.listPaged({ ...query, pageNumber: i + 2 }),
        );
        return forkJoin(rest).pipe(
          map((results) => [...(first.items ?? []), ...results.flatMap((r) => r.items ?? [])]),
        );
      }),
    );
  }
}
