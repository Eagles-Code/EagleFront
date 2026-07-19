import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeMrpShortageDashboard } from './mrp-shortage-dashboard-dto-normalize';
import {
  MrpShortageStatusFilter,
  type MrpShortageDashboardDto,
  type MrpShortageDashboardQuery,
} from './mrp-shortage-dashboard.model';

@Injectable({ providedIn: 'root' })
export class ManufacturingMrpService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/mrp';

  getShortageDashboard(query: MrpShortageDashboardQuery): Observable<MrpShortageDashboardDto> {
    let params = new HttpParams()
      .set('BranchPublicId', query.branchPublicId.trim())
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 10))
      .set('ShortageStatus', String(query.shortageStatus ?? MrpShortageStatusFilter.BelowMinimum));

    if (query.warehousePublicId?.trim()) {
      params = params.set('WarehousePublicId', query.warehousePublicId.trim());
    }
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }
    if (query.includeInactiveRules) {
      params = params.set('IncludeInactiveRules', 'true');
    }

    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/shortage-dashboard`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMrpShortageDashboard(raw)));
  }
}
