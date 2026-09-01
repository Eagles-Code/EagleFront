import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizePagedMaintenanceInServiceByProduct,
  normalizePagedMaintenanceInServiceBySerial,
  normalizePagedMaintenanceInventoryHistory,
} from './maintenance-inventory-dto-normalize';
import type {
  MaintenanceInServiceByProductDto,
  MaintenanceInServiceBySerialDto,
  MaintenanceInventoryHistoryItemDto,
  MaintenanceInventoryHistoryQuery,
  MaintenanceInventoryListQuery,
} from './maintenance-inventory.model';

@Injectable({ providedIn: 'root' })
export class MaintenanceInventoryService {
  private readonly http = inject(HttpClient);

  listHistory(query: MaintenanceInventoryHistoryQuery): Observable<PagedResult<MaintenanceInventoryHistoryItemDto>> {
    return this.http
      .get<ApiResponse<unknown>>('maintenance/inventory/history', { params: this.buildHistoryParams(query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedMaintenanceInventoryHistory(raw)));
  }

  listInServiceByProduct(
    query: MaintenanceInventoryListQuery,
  ): Observable<PagedResult<MaintenanceInServiceByProductDto>> {
    return this.http
      .get<ApiResponse<unknown>>('maintenance/inventory/in-service/by-product', {
        params: this.buildListParams(query),
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedMaintenanceInServiceByProduct(raw)));
  }

  listInServiceBySerial(
    query: MaintenanceInventoryListQuery,
  ): Observable<PagedResult<MaintenanceInServiceBySerialDto>> {
    return this.http
      .get<ApiResponse<unknown>>('maintenance/inventory/in-service/by-serial', {
        params: this.buildListParams(query),
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedMaintenanceInServiceBySerial(raw)));
  }

  private buildListParams(query: MaintenanceInventoryListQuery): HttpParams {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const branch = query.branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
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
    return params;
  }

  private buildHistoryParams(query: MaintenanceInventoryHistoryQuery): HttpParams {
    let params = this.buildListParams(query);
    const from = query.fromUtc?.trim();
    if (from) {
      params = params.set('FromUtc', from);
    }
    const to = query.toUtc?.trim();
    if (to) {
      params = params.set('ToUtc', to);
    }
    if (query.inServiceOnly === true) {
      params = params.set('InServiceOnly', 'true');
    }
    if (query.completedOnly === true) {
      params = params.set('CompletedOnly', 'true');
    }
    return params;
  }
}
