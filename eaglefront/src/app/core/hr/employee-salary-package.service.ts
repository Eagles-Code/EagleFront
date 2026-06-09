import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  EmployeeSalaryPackageDto,
  UpsertEmployeeSalaryPackagePayload,
} from '../models/salary-package.model';

function num(o: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return 0;
}

function numNull(o: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = o[k];
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function bool(o: Record<string, unknown>, ...keys: string[]): boolean {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.toLowerCase() === 'true';
  }
  return true;
}

function strNull(o: Record<string, unknown>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = o[k];
    if (v === null || v === undefined || v === '') return null;
    return String(v);
  }
  return null;
}

function normalizeSalaryPackage(raw: unknown): EmployeeSalaryPackageDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    basicSalary: num(o, 'basicSalary', 'BasicSalary'),
    housingAllowance: num(o, 'housingAllowance', 'HousingAllowance'),
    transportationAllowance: num(o, 'transportationAllowance', 'TransportationAllowance'),
    insurableSalary: numNull(o, 'insurableSalary', 'InsurableSalary'),
    isSocialInsuranceEnrolled: bool(o, 'isSocialInsuranceEnrolled', 'IsSocialInsuranceEnrolled'),
    socialInsuranceOverridePct: numNull(o, 'socialInsuranceOverridePct', 'SocialInsuranceOverridePct'),
    isHealthInsuranceEnrolled: bool(o, 'isHealthInsuranceEnrolled', 'IsHealthInsuranceEnrolled'),
    healthInsuranceOverrideAmount: numNull(o, 'healthInsuranceOverrideAmount', 'HealthInsuranceOverrideAmount'),
    healthInsuranceOverridePct: numNull(o, 'healthInsuranceOverridePct', 'HealthInsuranceOverridePct'),
    activeContractPublicId: strNull(o, 'activeContractPublicId', 'ActiveContractPublicId'),
    grossSalary: num(o, 'grossSalary', 'GrossSalary'),
    insurableBase: num(o, 'insurableBase', 'InsurableBase'),
    socialInsuranceDeduction: num(o, 'socialInsuranceDeduction', 'SocialInsuranceDeduction'),
    healthInsuranceDeduction: num(o, 'healthInsuranceDeduction', 'HealthInsuranceDeduction'),
    totalDeductions: num(o, 'totalDeductions', 'TotalDeductions'),
    netSalary: num(o, 'netSalary', 'NetSalary'),
    socialInsuranceCompanyContribution: num(
      o,
      'socialInsuranceCompanyContribution',
      'SocialInsuranceCompanyContribution',
    ),
  };
}

@Injectable({ providedIn: 'root' })
export class EmployeeSalaryPackageService {
  private readonly http = inject(HttpClient);

  get(employeePublicId: string): Observable<EmployeeSalaryPackageDto> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/employees/${encodeURIComponent(employeePublicId)}/salary-package`)
      .pipe(map(unwrapApiResponse), map(normalizeSalaryPackage));
  }

  upsert(employeePublicId: string, payload: UpsertEmployeeSalaryPackagePayload): Observable<EmployeeSalaryPackageDto> {
    return this.http
      .put<ApiResponse<unknown>>(
        `hr/employees/${encodeURIComponent(employeePublicId)}/salary-package`,
        payload,
      )
      .pipe(map(unwrapApiResponse), map(normalizeSalaryPackage));
  }
}
