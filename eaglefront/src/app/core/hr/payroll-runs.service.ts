import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  PayrollGenerateItemsPayload,
  PayrollGenerateItemsResultDto,
  PayrollItemListItemDto,
  PayrollItemUpsertPayload,
  PayrollItemsListQuery,
  PayrollRunCreatePayload,
  PayrollRunDetailDto,
  PayrollRunListItemDto,
  PayrollRunPayPayload,
  PayrollRunUpdatePayload,
  PayrollRunsListQuery,
} from '../models/payroll-run.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  extractCreatedPayrollRunPublicId,
  normalizePagedPayrollItemResult,
  normalizePagedPayrollRunResult,
  normalizePayrollGenerateItemsResult,
  normalizePayrollRunDetail,
} from './payroll-run-dto-normalize';

function toCreateRunBody(p: PayrollRunCreatePayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    PeriodStart: p.periodStart,
    PeriodEnd: p.periodEnd,
    Notes: p.notes ?? null,
  };
}

function toUpdateRunBody(p: PayrollRunUpdatePayload): Record<string, unknown> {
  return {
    PeriodStart: p.periodStart,
    PeriodEnd: p.periodEnd,
    Notes: p.notes ?? null,
  };
}

function toItemBody(p: PayrollItemUpsertPayload): Record<string, unknown> {
  return {
    EmployeePublicId: p.employeePublicId,
    ItemType: p.itemType,
    Amount: p.amount,
    IsEarning: p.isEarning,
    Notes: p.notes ?? null,
    CostCenterPublicId: p.costCenterPublicId ?? null,
  };
}

function toPayBody(p: PayrollRunPayPayload): Record<string, unknown> {
  return {
    PaymentDate: p.paymentDate,
    SafePublicId: p.safePublicId ?? null,
    BankAccountPublicId: p.bankAccountPublicId ?? null,
    PaymentMethod: p.paymentMethod,
  };
}

function toGenerateBody(p: PayrollGenerateItemsPayload): Record<string, unknown> {
  const source =
    p.source === 'ActiveContracts' ? 2 : 1;
  return {
    Source: source,
    SkipExistingEmployees: p.skipExistingEmployees ?? true,
  };
}

function assertSucceeded(res: ApiResponse<unknown>): void {
  if (res.succeeded) {
    return;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

@Injectable({ providedIn: 'root' })
export class PayrollRunsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/payroll-runs';

  listPaged(query: PayrollRunsListQuery): Observable<PagedResult<PayrollRunListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize))
      .set('branchPublicId', query.branchPublicId.trim());
    if (query.status !== undefined && query.status !== null) {
      params = params.set('status', String(query.status));
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPayrollRunResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<PayrollRunDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePayrollRunDetail(raw)));
  }

  listItems(runPublicId: string, query: PayrollItemsListQuery): Observable<PagedResult<PayrollItemListItemDto>> {
    const params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(runPublicId)}/items`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedPayrollItemResult(raw)));
  }

  create(body: PayrollRunCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateRunBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPayrollRunPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing payroll run id in response', null, null);
        }
        return id;
      }),
    );
  }

  updateDraft(publicId: string, body: PayrollRunUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateRunBody(body))
      .pipe(map((res) => assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => assertSucceeded(res)),
    );
  }

  complete(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/complete`, {})
      .pipe(map((res) => assertSucceeded(res)));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map((res) => assertSucceeded(res)));
  }

  pay(publicId: string, body: PayrollRunPayPayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/pay`, toPayBody(body))
      .pipe(map((res) => assertSucceeded(res)));
  }

  addItem(runPublicId: string, body: PayrollItemUpsertPayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(runPublicId)}/items`, toItemBody(body))
      .pipe(map((res) => assertSucceeded(res)));
  }

  updateItem(itemPublicId: string, body: PayrollItemUpsertPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/items/${encodeURIComponent(itemPublicId)}`, toItemBody(body))
      .pipe(map((res) => assertSucceeded(res)));
  }

  deleteItem(itemPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/items/${encodeURIComponent(itemPublicId)}`)
      .pipe(map((res) => assertSucceeded(res)));
  }

  generateItems(
    runPublicId: string,
    body: PayrollGenerateItemsPayload,
  ): Observable<PayrollGenerateItemsResultDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(runPublicId)}/generate-items`, toGenerateBody(body))
      .pipe(map(unwrapApiResponse), map((raw) => normalizePayrollGenerateItemsResult(raw)));
  }

  getPayslip(runPublicId: string, employeePublicId: string): Observable<EmployeePayslipDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(runPublicId)}/employees/${encodeURIComponent(employeePublicId)}/payslip`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeePayslip(raw)));
  }

  listItemsByEmployee(runPublicId: string): Observable<PayrollItemsByEmployeeDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(runPublicId)}/items/by-employee`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePayrollItemsByEmployee(raw)));
  }
}

export interface PayrollItemsByEmployeeDto {
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  lineCount: number;
  basicSalary: number;
  housingAllowance: number;
  transportationAllowance: number;
  insurableSalary: number | null;
  insurableBase: number;
  socialInsuranceDeduction: number;
  healthInsuranceDeduction: number;
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
}

export interface EmployeePayslipSalarySummaryDto {
  basicSalary: number;
  housingAllowance: number;
  transportationAllowance: number;
  grossSalary: number;
  insurableSalary: number | null;
  insurableBase: number;
  socialInsuranceDeduction: number;
  healthInsuranceDeduction: number;
  netSalary: number;
}

export interface EmployeePayslipDto {
  employee: {
    publicId: string;
    employeeCode: string;
    nameAr: string;
    nameEn: string;
    departmentNameAr: string | null;
    departmentNameEn: string | null;
  };
  run: {
    publicId: string;
    runCode: string;
    periodStart: string;
    periodEnd: string;
  };
  lines: { publicId: string; itemType: number; amount: number; isEarning: boolean; notes: string | null }[];
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
  salarySummary: EmployeePayslipSalarySummaryDto;
}

function num(raw: unknown, ...keys: string[]): number {
  const o = raw as Record<string, unknown>;
  for (const key of keys) {
    const v = o[key];
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return 0;
}

function str(raw: unknown, ...keys: string[]): string {
  const o = raw as Record<string, unknown>;
  for (const key of keys) {
    const v = o[key];
    if (typeof v === 'string') return v;
  }
  return '';
}

function normalizePayrollItemsByEmployee(raw: unknown): PayrollItemsByEmployeeDto[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { items?: unknown })?.items) ? (raw as { items: unknown[] }).items : [];
  return list.map((row) => {
    const pid = str(row, 'employeePublicId', 'EmployeePublicId');
    const insurableRaw = (row as Record<string, unknown>)['insurableSalary'] ?? (row as Record<string, unknown>)['InsurableSalary'];
    return {
      employeePublicId: normalizeGuidString(pid) || pid,
      employeeCode: str(row, 'employeeCode', 'EmployeeCode'),
      employeeNameAr: str(row, 'employeeNameAr', 'EmployeeNameAr'),
      employeeNameEn: str(row, 'employeeNameEn', 'EmployeeNameEn'),
      lineCount: num(row, 'lineCount', 'LineCount'),
      basicSalary: num(row, 'basicSalary', 'BasicSalary'),
      housingAllowance: num(row, 'housingAllowance', 'HousingAllowance'),
      transportationAllowance: num(row, 'transportationAllowance', 'TransportationAllowance'),
      insurableSalary:
        insurableRaw === null || insurableRaw === undefined || insurableRaw === ''
          ? null
          : num(row, 'insurableSalary', 'InsurableSalary'),
      insurableBase: num(row, 'insurableBase', 'InsurableBase'),
      socialInsuranceDeduction: num(row, 'socialInsuranceDeduction', 'SocialInsuranceDeduction'),
      healthInsuranceDeduction: num(row, 'healthInsuranceDeduction', 'HealthInsuranceDeduction'),
      totalEarnings: num(row, 'totalEarnings', 'TotalEarnings'),
      totalDeductions: num(row, 'totalDeductions', 'TotalDeductions'),
      netPay: num(row, 'netPay', 'NetPay'),
    };
  });
}

function normalizeSalarySummary(raw: unknown): EmployeePayslipSalarySummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const insurableRaw = o['insurableSalary'] ?? o['InsurableSalary'];
  return {
    basicSalary: num(o, 'basicSalary', 'BasicSalary'),
    housingAllowance: num(o, 'housingAllowance', 'HousingAllowance'),
    transportationAllowance: num(o, 'transportationAllowance', 'TransportationAllowance'),
    grossSalary: num(o, 'grossSalary', 'GrossSalary'),
    insurableSalary:
      insurableRaw === null || insurableRaw === undefined || insurableRaw === ''
        ? null
        : num(o, 'insurableSalary', 'InsurableSalary'),
    insurableBase: num(o, 'insurableBase', 'InsurableBase'),
    socialInsuranceDeduction: num(o, 'socialInsuranceDeduction', 'SocialInsuranceDeduction'),
    healthInsuranceDeduction: num(o, 'healthInsuranceDeduction', 'HealthInsuranceDeduction'),
    netSalary: num(o, 'netSalary', 'NetSalary'),
  };
}

function normalizeEmployeePayslip(raw: unknown): EmployeePayslipDto {
  const o = raw as Record<string, unknown>;
  const emp = (o['employee'] ?? o['Employee'] ?? {}) as Record<string, unknown>;
  const run = (o['run'] ?? o['Run'] ?? {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'] ?? [];
  const lines = (Array.isArray(linesRaw) ? linesRaw : []).map((l) => ({
    publicId: str(l, 'publicId', 'PublicId'),
    itemType: num(l, 'itemType', 'ItemType'),
    amount: num(l, 'amount', 'Amount'),
    isEarning: Boolean((l as Record<string, unknown>)['isEarning'] ?? (l as Record<string, unknown>)['IsEarning']),
    notes: str(l, 'notes', 'Notes') || null,
  }));
  return {
    employee: {
      publicId: str(emp, 'publicId', 'PublicId'),
      employeeCode: str(emp, 'employeeCode', 'EmployeeCode'),
      nameAr: str(emp, 'nameAr', 'NameAr'),
      nameEn: str(emp, 'nameEn', 'NameEn'),
      departmentNameAr: str(emp, 'departmentNameAr', 'DepartmentNameAr') || null,
      departmentNameEn: str(emp, 'departmentNameEn', 'DepartmentNameEn') || null,
    },
    run: {
      publicId: str(run, 'publicId', 'PublicId'),
      runCode: str(run, 'runCode', 'RunCode'),
      periodStart: str(run, 'periodStart', 'PeriodStart'),
      periodEnd: str(run, 'periodEnd', 'PeriodEnd'),
    },
    lines,
    totalEarnings: num(o, 'totalEarnings', 'TotalEarnings'),
    totalDeductions: num(o, 'totalDeductions', 'TotalDeductions'),
    netPay: num(o, 'netPay', 'NetPay'),
    salarySummary: normalizeSalarySummary(o['salarySummary'] ?? o['SalarySummary'] ?? {}),
  };
}
