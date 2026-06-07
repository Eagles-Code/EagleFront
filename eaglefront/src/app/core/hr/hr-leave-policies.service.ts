import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { HrLeavePoliciesDto } from '../models/hr-settings.model';
import { normalizeLeavePolicies } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrLeavePoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/leave-policies';

  get(): Observable<HrLeavePoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeLeavePolicies));
  }

  save(body: HrLeavePoliciesDto): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(this.base, {
      AnnualBalanceDays: body.annualBalanceDays,
      MaxCarryOverDays: body.maxCarryOverDays,
      BalanceRenewalMode: body.balanceRenewalMode,
      AccrualDuringProbation: body.accrualDuringProbation,
      MinAdvanceNoticeDays: body.minAdvanceNoticeDays,
      MaxConsecutiveDays: body.maxConsecutiveDays,
      ColleagueOverlapMode: body.colleagueOverlapMode,
      DeductWeekends: body.deductWeekends,
      SickLeaveTiers: body.sickLeaveTiers.map((t) => ({ Days: t.days, PayPercent: t.payPercent })),
      MedicalReportRequired: body.medicalReportRequired,
      MedicalReportAfterDays: body.medicalReportAfterDays,
    }).pipe(map(() => undefined));
  }
}
