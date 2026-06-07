import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { EmployeeSalaryPreviewDto } from '../models/salary-preview.model';

function num(o: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null && v !== '') return Number(v);
  }
  return 0;
}

function normalizeSalaryPreview(raw: unknown): EmployeeSalaryPreviewDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    basicSalary: num(o, 'basicSalary', 'BasicSalary'),
    housingAllowance: num(o, 'housingAllowance', 'HousingAllowance'),
    transportationAllowance: num(o, 'transportationAllowance', 'TransportationAllowance'),
    grossSalary: num(o, 'grossSalary', 'GrossSalary'),
    insurableSalary: (() => {
      const v = o['insurableSalary'] ?? o['InsurableSalary'];
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    })(),
    insurableBase: num(o, 'insurableBase', 'InsurableBase'),
    socialInsuranceDeduction: num(o, 'socialInsuranceDeduction', 'SocialInsuranceDeduction'),
    healthInsuranceDeduction: num(o, 'healthInsuranceDeduction', 'HealthInsuranceDeduction'),
    totalDeductions: num(o, 'totalDeductions', 'TotalDeductions'),
    netSalary: num(o, 'netSalary', 'NetSalary'),
    socialInsuranceCompanyContribution: num(o, 'socialInsuranceCompanyContribution', 'SocialInsuranceCompanyContribution'),
  };
}

@Injectable({ providedIn: 'root' })
export class EmployeeSalaryPreviewService {
  private readonly http = inject(HttpClient);

  get(employeePublicId: string): Observable<EmployeeSalaryPreviewDto> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/employees/${encodeURIComponent(employeePublicId)}/salary-preview`)
      .pipe(map(unwrapApiResponse), map(normalizeSalaryPreview));
  }
}
