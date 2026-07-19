import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { HrAttendancePoliciesDto } from '../models/hr-settings.model';
import { normalizeAttendancePolicies } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrAttendancePoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-policies';

  get(): Observable<HrAttendancePoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeAttendancePolicies));
  }

  save(body: HrAttendancePoliciesDto): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(this.base, {
      GraceMinutes: body.graceMinutes,
      WorkingDays: body.workingDays,
      AutoCheckoutEnabled: body.autoCheckoutEnabled,
      AutoCheckoutMode: body.autoCheckoutMode,
      AutoCheckoutNotifyEmployee: body.autoCheckoutNotifyEmployee,
      LateDeductionType: body.lateDeductionType,
      LateDeductionValue: body.lateDeductionValue,
      AbsenceDeductionType: body.absenceDeductionType,
      AbsenceDeductionValue: body.absenceDeductionValue,
    }).pipe(map(() => undefined));
  }
}
