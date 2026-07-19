import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeManufacturingSettingsDetail } from './manufacturing-settings-dto-normalize';
import type {
  ManufacturingSettingsDto,
  ManufacturingSettingsUpsertPayload,
} from './manufacturing-settings.model';

function toUpsertBody(p: ManufacturingSettingsUpsertPayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    DefaultWipAccountPublicId: p.defaultWipAccountPublicId,
    DefaultProductionVarianceAccountPublicId: p.defaultProductionVarianceAccountPublicId,
    DefaultOverheadAbsorptionAccountPublicId: p.defaultOverheadAbsorptionAccountPublicId,
    DefaultLaborClearingAccountPublicId: p.defaultLaborClearingAccountPublicId,
    CostingMethod: p.costingMethod,
    IsBomManagementEnabled: p.isBomManagementEnabled,
    IsWorkCentersEnabled: p.isWorkCentersEnabled,
    WorkOrderSchedulingMode: p.workOrderSchedulingMode,
  };
}

@Injectable({ providedIn: 'root' })
export class ManufacturingSettingsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/settings';

  getByBranch(branchPublicId: string): Observable<ManufacturingSettingsDto> {
    const params = new HttpParams().set('branchPublicId', branchPublicId.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeManufacturingSettingsDetail(raw)),
    );
  }

  upsert(payload: ManufacturingSettingsUpsertPayload): Observable<ManufacturingSettingsDto> {
    return this.http.put<ApiResponse<unknown>>(this.base, toUpsertBody(payload)).pipe(
      map(unwrapApiResponse),
      switchMap(() => this.getByBranch(payload.branchPublicId)),
    );
  }
}
