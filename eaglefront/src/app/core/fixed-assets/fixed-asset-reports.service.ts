import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { AssetDashboardDto, AssetRegisterReportRowDto } from './fixed-asset.model';
import { normalizeAssetDashboard, normalizeAssetRegisterReportRow } from './fixed-assets-dto-normalize';

@Injectable({ providedIn: 'root' })
export class FixedAssetReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'fixed-assets/reports';

  getAssetRegister(
    branchPublicId: string,
    assetCategoryPublicId?: string | null,
    costCenterPublicId?: string | null,
  ): Observable<AssetRegisterReportRowDto[]> {
    let params = new HttpParams().set('BranchPublicId', branchPublicId);
    if (assetCategoryPublicId?.trim()) {
      params = params.set('AssetCategoryPublicId', assetCategoryPublicId.trim());
    }
    if (costCenterPublicId?.trim()) params = params.set('CostCenterPublicId', costCenterPublicId.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/asset-register`, { params }).pipe(
      map((res) => extractApiList<unknown>(res).map((row) => normalizeAssetRegisterReportRow(row))),
    );
  }

  getDashboard(branchPublicId?: string | null): Observable<AssetDashboardDto> {
    let params = new HttpParams();
    if (branchPublicId?.trim()) params = params.set('BranchPublicId', branchPublicId.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/dashboard`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeAssetDashboard(raw)),
    );
  }
}
