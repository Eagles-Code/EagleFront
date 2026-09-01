import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { extractCreatedPublicId } from '../warehouses/warehouse-dto-normalize';
import type {
  InventoryWriteOffCreatePayload,
  InventoryWriteOffListItemDto,
  InventoryWriteOffsListQuery,
} from './inventory-write-off.model';

function normalizeWriteOff(raw: unknown): InventoryWriteOffListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: String(o['publicId'] ?? o['PublicId'] ?? ''),
    code: String(o['code'] ?? o['Code'] ?? ''),
    warehousePublicId: String(o['warehousePublicId'] ?? o['WarehousePublicId'] ?? ''),
    warehouseCode: String(o['warehouseCode'] ?? o['WarehouseCode'] ?? ''),
    productPublicId: String(o['productPublicId'] ?? o['ProductPublicId'] ?? ''),
    productCode: String(o['productCode'] ?? o['ProductCode'] ?? ''),
    writeOffType: Number(o['writeOffType'] ?? o['WriteOffType'] ?? 0),
    qty: Number(o['qty'] ?? o['Qty'] ?? 0),
    unitCost: Number(o['unitCost'] ?? o['UnitCost'] ?? 0),
    status: Number(o['status'] ?? o['Status'] ?? 0),
    writeOffDate: String(o['writeOffDate'] ?? o['WriteOffDate'] ?? ''),
    reason: (o['reason'] ?? o['Reason'] ?? null) as string | null,
  };
}

@Injectable({ providedIn: 'root' })
export class InventoryWriteOffsService {
  private readonly http = inject(HttpClient);

  list(query: InventoryWriteOffsListQuery = {}): Observable<InventoryWriteOffListItemDto[]> {
    let params = new HttpParams();
    if (query.branchPublicId?.trim()) {
      params = params.set('branchPublicId', query.branchPublicId.trim());
    }
    if (query.warehousePublicId?.trim()) {
      params = params.set('warehousePublicId', query.warehousePublicId.trim());
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>('inventory/write-offs', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const rows = Array.isArray(raw) ? raw : [];
        return rows.map((r) => normalizeWriteOff(r));
      }),
    );
  }

  create(payload: InventoryWriteOffCreatePayload): Observable<string> {
    const body: Record<string, unknown> = {
      warehousePublicId: payload.warehousePublicId,
      productPublicId: payload.productPublicId,
      productVariantPublicId: payload.productVariantPublicId ?? null,
      batchPublicId: payload.batchPublicId ?? null,
      writeOffType: payload.writeOffType,
      quantity: payload.quantity,
      unitPublicId: payload.unitPublicId,
      writeOffDate: payload.writeOffDate,
      reason: payload.reason ?? null,
      notesAr: payload.notesAr ?? null,
      notesEn: payload.notesEn ?? null,
      serialNumbers: payload.serialNumbers ?? null,
      WarehousePublicId: payload.warehousePublicId,
      ProductPublicId: payload.productPublicId,
      ProductVariantPublicId: payload.productVariantPublicId ?? null,
      BatchPublicId: payload.batchPublicId ?? null,
      WriteOffType: payload.writeOffType,
      Quantity: payload.quantity,
      UnitPublicId: payload.unitPublicId,
      WriteOffDate: payload.writeOffDate,
      Reason: payload.reason ?? null,
      NotesAr: payload.notesAr ?? null,
      NotesEn: payload.notesEn ?? null,
      SerialNumbers: payload.serialNumbers ?? null,
    };
    return this.http
      .post<ApiResponse<unknown>>('inventory/write-offs', body)
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  post(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`inventory/write-offs/${encodeURIComponent(publicId)}/post`, {})
      .pipe(map(() => undefined));
  }
}
