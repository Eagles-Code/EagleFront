import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { HrPayrollPoliciesDto } from '../models/hr-settings.model';
import { normalizePayrollPolicies } from './hr-settings-dto-normalize';

@Injectable({ providedIn: 'root' })
export class HrPayrollPoliciesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/payroll-policies';

  get(): Observable<HrPayrollPoliciesDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(map(unwrapApiResponse), map(normalizePayrollPolicies));
  }

  save(body: HrPayrollPoliciesDto): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(this.base, {
        SocialInsurancePercentageEmployee: body.socialInsurancePercentageEmployee,
        SocialInsurancePercentageCompany: body.socialInsurancePercentageCompany,
        InsurableSalaryBase: body.insurableSalaryBase,
        HealthInsuranceMode: body.healthInsuranceMode,
        HealthInsurancePercentageEmployee: body.healthInsurancePercentageEmployee,
        HealthInsuranceFixedAmount: body.healthInsuranceFixedAmount,
      })
      .pipe(map(() => undefined));
  }
}
