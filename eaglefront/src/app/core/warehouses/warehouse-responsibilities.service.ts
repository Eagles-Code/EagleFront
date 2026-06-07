import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import {
  normalizeWarehouseResponsibilityList,
} from './warehouse-responsibility-dto-normalize';

export interface WarehouseResponsibilityDto {
  publicId: string;
  userPublicId: string;
  userName: string;
  fullNameAr?: string | null;
  fullNameEn?: string | null;
  responsibilityLevel: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}

export interface AssignWarehouseResponsibilityPayload {
  userPublicId: string;
  responsibilityLevel: number;
  effectiveFromUtc?: string | null;
}

@Injectable({ providedIn: 'root' })
export class WarehouseResponsibilitiesService {
  private readonly http = inject(HttpClient);

  list(warehousePublicId: string, includeInactive = false): Observable<WarehouseResponsibilityDto[]> {
    return this.http
      .get<ApiResponse<WarehouseResponsibilityDto[]>>(`warehouses/${warehousePublicId}/responsibilities`, {
        params: { includeInactive: String(includeInactive) },
      })
      .pipe(
        map((res) => unwrapApiResponse(res) ?? []),
        map((raw) => normalizeWarehouseResponsibilityList(raw)),
      );
  }

  assign(warehousePublicId: string, payload: AssignWarehouseResponsibilityPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`warehouses/${warehousePublicId}/responsibilities`, {
        UserPublicId: payload.userPublicId,
        userPublicId: payload.userPublicId,
        ResponsibilityLevel: payload.responsibilityLevel,
        responsibilityLevel: payload.responsibilityLevel,
        EffectiveFromUtc: payload.effectiveFromUtc,
        effectiveFromUtc: payload.effectiveFromUtc,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  deactivate(warehousePublicId: string, responsibilityPublicId: string): Observable<void> {
    return this.http
      .delete<unknown>(`warehouses/${warehousePublicId}/responsibilities/${responsibilityPublicId}`)
      .pipe(map(() => undefined));
  }
}
