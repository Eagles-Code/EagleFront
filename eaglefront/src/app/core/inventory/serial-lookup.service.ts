import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeInventorySerialListItem } from './inventory-serial-dto-normalize';
import type { InventorySerialStatusValue } from './inventory-serial.model';
import type { SerialLookupOptions, SerialLookupResult } from './serial-lookup-result.model';

@Injectable({ providedIn: 'root' })
export class SerialLookupService {
  private readonly http = inject(HttpClient);

  /** `GET /api/inventory/serials/lookup` — exact serial existence check. */
  lookup(serialNo: string, options: SerialLookupOptions = {}): Observable<SerialLookupResult> {
    const sn = serialNo.trim();
    let params = new HttpParams().set('SerialNo', sn);
    const product = options.productPublicId?.trim();
    if (product) {
      params = params.set('ProductPublicId', product);
    }
    const warehouse = options.warehousePublicId?.trim();
    if (warehouse) {
      params = params.set('WarehousePublicId', warehouse);
    }
    if (options.status !== undefined && options.status !== null) {
      params = params.set('Status', String(options.status));
    }

    return this.http.get<ApiResponse<unknown>>('inventory/serials/lookup', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => this.normalize(raw, sn)),
    );
  }

  private normalize(raw: unknown, serialNo: string): SerialLookupResult {
    const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const found = Boolean(o['found'] ?? o['Found']);
    const rawMatches = (o['exactMatches'] ?? o['ExactMatches']) as unknown;
    const exactMatches = Array.isArray(rawMatches)
      ? rawMatches.map((row) => normalizeInventorySerialListItem(row))
      : [];
    const normalized = serialNo.toLowerCase();
    const filtered = exactMatches.filter((row) => row.serialNo.trim().toLowerCase() === normalized);
    const matches = filtered.length > 0 ? filtered : exactMatches;
    return {
      found: found && matches.length > 0,
      exactMatches: matches,
      exactMatch: matches[0] ?? null,
    };
  }
}

export type { InventorySerialStatusValue };
