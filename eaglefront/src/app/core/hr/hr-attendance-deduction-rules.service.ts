import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { AttendanceDeductionRuleDto, AttendanceDeductionRulePayload } from '../models/hr-settings.model';
import { normalizeDeductionRuleList } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrAttendanceDeductionRulesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-deduction-rules';

  list(): Observable<AttendanceDeductionRuleDto[]> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeDeductionRuleList));
  }

  create(body: AttendanceDeductionRulePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => String(raw)),
    );
  }

  update(publicId: string, body: AttendanceDeductionRulePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/${publicId}`, toBody(body)).pipe(map(() => undefined));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${publicId}`).pipe(map(() => undefined));
  }
}

function toBody(body: AttendanceDeductionRulePayload): Record<string, unknown> {
  return {
    Reason: body.reason,
    Occurrence: body.occurrence,
    ActionType: body.actionType,
    ActionValue: body.actionValue,
    IsActive: body.isActive,
    SortOrder: body.sortOrder,
  };
}
