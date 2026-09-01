import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { extractCreatedPublicId } from '../warehouses/warehouse-dto-normalize';
import type {
  InventoryBatchCreatePayload,
  InventoryBatchListItemDto,
  InventoryBatchesListQuery,
  InventoryBatchUpdatePayload,
} from './inventory-batch.model';
import { normalizeInventoryBatchListItem, normalizePagedInventoryBatchResult } from './inventory-batch-dto-normalize';

function toBatchCreateBody(p: InventoryBatchCreatePayload): Record<string, unknown> {
  const warehousePublicId = p.warehousePublicId;
  const productPublicId = p.productPublicId;
  const batchNo = p.batchNo;
  const unitCost = p.unitCost;
  const productionDate = p.productionDate ?? null;
  const expiryDate = p.expiryDate ?? null;
  const body: Record<string, unknown> = {
    warehousePublicId,
    productPublicId,
    batchNo,
    unitCost,
    productionDate,
    expiryDate,
    WarehousePublicId: warehousePublicId,
    ProductPublicId: productPublicId,
    BatchNo: batchNo,
    UnitCost: unitCost,
    ProductionDate: productionDate,
    ExpiryDate: expiryDate,
  };
  const variant = p.productVariantPublicId?.trim();
  if (variant) {
    body['productVariantPublicId'] = variant;
    body['ProductVariantPublicId'] = variant;
  }
  return body;
}

function toBatchUpdateBody(p: InventoryBatchUpdatePayload): Record<string, unknown> {
  const batchNo = p.batchNo;
  const unitCost = p.unitCost;
  const productionDate = p.productionDate ?? null;
  const expiryDate = p.expiryDate ?? null;
  const isActive = p.isActive;
  return {
    batchNo,
    unitCost,
    productionDate,
    expiryDate,
    isActive,
    BatchNo: batchNo,
    UnitCost: unitCost,
    ProductionDate: productionDate,
    ExpiryDate: expiryDate,
    IsActive: isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class InventoryBatchesService {
  private readonly http = inject(HttpClient);

  listPaged(query: InventoryBatchesListQuery): Observable<PagedResult<InventoryBatchListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const search = query.search?.trim();
    if (search) {
      params = params.set('Search', search);
    }
    const wh = query.warehousePublicId?.trim();
    if (wh) {
      params = params.set('WarehousePublicId', wh);
    }
    const prod = query.productPublicId?.trim();
    if (prod) {
      params = params.set('ProductPublicId', prod);
    }
    if (query.includeInactive !== undefined) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    if (query.expiryFromUtc?.trim()) {
      params = params.set('ExpiryFromUtc', query.expiryFromUtc.trim());
    }
    if (query.expiryToUtc?.trim()) {
      params = params.set('ExpiryToUtc', query.expiryToUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>('inventory/batches', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryBatchResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<InventoryBatchListItemDto> {
    return this.http
      .get<ApiResponse<unknown>>(`inventory/batches/${encodeURIComponent(publicId)}`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeInventoryBatchListItem(raw)),
      );
  }

  /** Recommendation only — never forced. `GET inventory/batches/recommend-fefo` */
  recommendFefo(query: {
    warehousePublicId: string;
    productPublicId: string;
    productVariantPublicId?: string | null;
    requiredQty?: number | null;
  }): Observable<{
    batchPublicId: string;
    batchNo: string;
    expiryDate: string | null;
    qtyOnHand: number;
    unitCost: number;
  } | null> {
    let params = new HttpParams()
      .set('warehousePublicId', query.warehousePublicId)
      .set('productPublicId', query.productPublicId);
    const variant = query.productVariantPublicId?.trim();
    if (variant) {
      params = params.set('productVariantPublicId', variant);
    }
    if (query.requiredQty != null && query.requiredQty > 0) {
      params = params.set('requiredQty', String(query.requiredQty));
    }
    return this.http
      .get<ApiResponse<unknown>>('inventory/batches/recommend-fefo', { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (!raw || typeof raw !== 'object') {
            return null;
          }
          const o = raw as Record<string, unknown>;
          const id = String(o['batchPublicId'] ?? o['BatchPublicId'] ?? '').trim();
          if (!id) {
            return null;
          }
          return {
            batchPublicId: id,
            batchNo: String(o['batchNo'] ?? o['BatchNo'] ?? ''),
            expiryDate: (o['expiryDate'] ?? o['ExpiryDate'] ?? null) as string | null,
            qtyOnHand: Number(o['qtyOnHand'] ?? o['QtyOnHand'] ?? 0),
            unitCost: Number(o['unitCost'] ?? o['UnitCost'] ?? 0),
          };
        }),
      );
  }

  /** `POST /api/inventory/batches` */
  create(payload: InventoryBatchCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>('inventory/batches', toBatchCreateBody(payload))
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  /** `PUT /api/inventory/batches/{publicId}` */
  update(publicId: string, payload: InventoryBatchUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `inventory/batches/${encodeURIComponent(publicId)}`,
        toBatchUpdateBody(payload),
      )
      .pipe(map(() => undefined));
  }
}
