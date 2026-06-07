import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { HrOvertimePoliciesDto } from '../models/hr-settings.model';
import { normalizeOvertimePolicies } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrOvertimePoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/overtime-policies';

  get(): Observable<HrOvertimePoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeOvertimePolicies));
  }

  save(body: HrOvertimePoliciesDto): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(this.base, {
      RateWeekday: body.rateWeekday,
      RateWeekend: body.rateWeekend,
      RatePublicHoliday: body.ratePublicHoliday,
      MaxHoursPerDay: body.maxHoursPerDay,
      MaxHoursPerMonth: body.maxHoursPerMonth,
    }).pipe(map(() => undefined));
  }
}
