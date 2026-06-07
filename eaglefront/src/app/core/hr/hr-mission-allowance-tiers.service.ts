import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { MissionAllowanceTierDto, MissionAllowanceTierPayload } from '../models/hr-settings.model';
import { normalizeMissionTierList } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrMissionAllowanceTiersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/mission-allowance-tiers';

  list(): Observable<MissionAllowanceTierDto[]> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeMissionTierList));
  }

  create(body: MissionAllowanceTierPayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => String(raw)),
    );
  }

  update(publicId: string, body: MissionAllowanceTierPayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/${publicId}`, toBody(body)).pipe(map(() => undefined));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${publicId}`).pipe(map(() => undefined));
  }
}

function toBody(body: MissionAllowanceTierPayload): Record<string, unknown> {
  return {
    JobGradeLabelAr: body.jobGradeLabelAr,
    JobGradeLabelEn: body.jobGradeLabelEn,
    LocationType: body.locationType,
    DailyAllowanceAmount: body.dailyAllowanceAmount,
    AccommodationTierAr: body.accommodationTierAr,
    AccommodationTierEn: body.accommodationTierEn,
    IsActive: body.isActive,
    SortOrder: body.sortOrder,
  };
}
