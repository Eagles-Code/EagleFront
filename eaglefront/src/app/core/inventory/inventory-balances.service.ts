import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { InventoryBalanceListItemDto, InventoryBalancesListQuery } from './inventory-balance.model';
import { normalizePagedInventoryBalanceResult } from './inventory-balance-dto-normalize';

@Injectable({ providedIn: 'root' })
export class InventoryBalancesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/inventory/balances` — requires `Inventory.Balance.View`. */
  listPaged(query: InventoryBalancesListQuery): Observable<PagedResult<InventoryBalanceListItemDto>> {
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
    return this.http.get<ApiResponse<unknown>>('inventory/balances', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryBalanceResult(raw)),
    );
  }
}
