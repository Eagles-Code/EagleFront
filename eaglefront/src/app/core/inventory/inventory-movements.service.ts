import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  InventoryMovementListItemDto,
  InventoryMovementsListQuery,
} from './inventory-movement.model';
import { normalizePagedInventoryMovementResult } from './inventory-movement-dto-normalize';

@Injectable({ providedIn: 'root' })
export class InventoryMovementsService {
  private readonly http = inject(HttpClient);

  /** `GET /api/inventory/movements` — requires `Inventory.Movement.View`. */
  listPaged(query: InventoryMovementsListQuery): Observable<PagedResult<InventoryMovementListItemDto>> {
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
    const from = query.fromUtc?.trim();
    if (from) {
      params = params.set('FromUtc', from);
    }
    const to = query.toUtc?.trim();
    if (to) {
      params = params.set('ToUtc', to);
    }
    if (query.descending !== undefined) {
      params = params.set('Descending', String(query.descending));
    }
    return this.http.get<ApiResponse<unknown>>('inventory/movements', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryMovementResult(raw)),
    );
  }
}
