import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export interface HrAttendancePoliciesDto {
  graceMinutesLate: number;
  graceMinutesEarlyLeave: number;
  requireCheckOut: boolean;
  overtimeMultiplier: number;
  missionDailyAllowance: number;
}

@Injectable({ providedIn: 'root' })
export class HrAttendancePoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-policies';

  get(): Observable<HrAttendancePoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map((raw) => this.norm(raw)));
  }

  save(body: HrAttendancePoliciesDto): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(this.base, {
      GraceMinutesLate: body.graceMinutesLate,
      GraceMinutesEarlyLeave: body.graceMinutesEarlyLeave,
      RequireCheckOut: body.requireCheckOut,
      OvertimeMultiplier: body.overtimeMultiplier,
      MissionDailyAllowance: body.missionDailyAllowance,
    }).pipe(map(() => undefined));
  }

  private norm(raw: unknown): HrAttendancePoliciesDto {
    const o = raw as Record<string, unknown>;
    return {
      graceMinutesLate: Number(o['graceMinutesLate'] ?? o['GraceMinutesLate'] ?? 0),
      graceMinutesEarlyLeave: Number(o['graceMinutesEarlyLeave'] ?? o['GraceMinutesEarlyLeave'] ?? 0),
      requireCheckOut: Boolean(o['requireCheckOut'] ?? o['RequireCheckOut'] ?? true),
      overtimeMultiplier: Number(o['overtimeMultiplier'] ?? o['OvertimeMultiplier'] ?? 1.5),
      missionDailyAllowance: Number(o['missionDailyAllowance'] ?? o['MissionDailyAllowance'] ?? 0),
    };
  }
}
