import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  InventoryTransferProductLineListItemDto,
  InventoryTransferProductLinesListQuery,
} from './inventory-transfer-product-line.model';
import { normalizePagedInventoryTransferProductLineResult } from './inventory-transfer-product-line-dto-normalize';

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
}
