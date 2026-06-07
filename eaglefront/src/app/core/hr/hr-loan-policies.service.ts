import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { HrLoanPoliciesDto } from '../models/hr-settings.model';
import { normalizeLoanPolicies } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrLoanPoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/loan-policies';

  get(): Observable<HrLoanPoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizeLoanPolicies));
  }

  save(body: HrLoanPoliciesDto): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(this.base, {
      MinServiceMonths: body.minServiceMonths,
      MaxMultiplier: body.maxMultiplier,
      AllowMultipleActiveLoans: body.allowMultipleActiveLoans,
    }).pipe(map(() => undefined));
  }
}
