import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { extractCreatedPublicId } from '../warehouses/warehouse-dto-normalize';
import type { InventoryOpeningBalanceCreatePayload } from './inventory-opening-balance.model';

function toOpeningBalanceBody(p: InventoryOpeningBalanceCreatePayload): Record<string, unknown> {
  const warehousePublicId = p.warehousePublicId;
  const productPublicId = p.productPublicId;
  const unitCost = p.unitCost;
  const movementDate = p.movementDate;
  const serials = (p.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean);
  /** API requires quantityBase === serialNumbers.length for serial-tracked products. */
  const quantityBase = serials.length > 0 ? serials.length : p.quantityBase;
  const body: Record<string, unknown> = {
    warehousePublicId,
    productPublicId,
    quantityBase,
    unitCost,
    movementDate,
    WarehousePublicId: warehousePublicId,
    ProductPublicId: productPublicId,
    QuantityBase: quantityBase,
    UnitCost: unitCost,
    MovementDate: movementDate,
  };
  const variant = p.productVariantPublicId?.trim();
  if (variant) {
    body['productVariantPublicId'] = variant;
    body['ProductVariantPublicId'] = variant;
  }
  if (serials.length > 0) {
    body['serialNumbers'] = serials;
    body['SerialNumbers'] = serials;
    if (serials.length === 1) {
      body['serialNo'] = serials[0];
      body['SerialNo'] = serials[0];
    }
  }
  const batchId = p.batchPublicId?.trim();
  if (batchId) {
    body['batchPublicId'] = batchId;
    body['BatchPublicId'] = batchId;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class InventoryOpeningBalancesService {
  private readonly http = inject(HttpClient);

  /** `POST /api/inventory/opening-balances` — requires `Inventory.Balance.Create`. */
  create(payload: InventoryOpeningBalanceCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>('inventory/opening-balances', toOpeningBalanceBody(payload))
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }
}
