import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  EmployeePayslipRedesignedDto,
  PayrollCrudPagedResult,
  PayrollCrudRow,
  PayrollDomainListQuery,
  PayrollRuleItemDto,
  PayrollRuleItemsByEmployeeDto,
  SalaryRuleDto,
  SalaryRuleUpsertPayload,
  SalaryStructureDto,
  SalaryStructureListItemDto,
  WorkEntriesListQuery,
  WorkEntryDto,
} from '../models/payroll-domain.model';
import {
  normalizeEmployeePayslipRedesigned,
  normalizePagedPayrollCrudResult,
  normalizePagedSalaryRules,
  normalizePagedSalaryStructures,
  normalizePagedWorkEntries,
  normalizePayrollRuleItem,
  normalizePayrollRuleItemsByEmployee,
  normalizeSalaryRule,
  normalizeSalaryStructure,
} from './payroll-domain-dto-normalize';

function addListParams(params: HttpParams, query: PayrollDomainListQuery): HttpParams {
  let next = params
    .set('PageNumber', String(query.pageNumber))
    .set('PageSize', String(query.pageSize));
  const search = query.search?.trim();
  if (search) {
    next = next.set('Search', search);
  }
  if (query.sortBy?.trim()) {
    next = next.set('SortBy', query.sortBy.trim());
  }
  if (query.sortDirection) {
    next = next.set('SortDirection', query.sortDirection);
  }
  return next;
}

function toPascalBody(row: PayrollCrudRow): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === 'publicId') {
      continue;
    }
    body[key.charAt(0).toUpperCase() + key.slice(1)] = value;
  }
  return body;
}

function toSalaryRuleBody(p: SalaryRuleUpsertPayload): Record<string, unknown> {
  return {
    SalaryStructurePublicId: p.salaryStructurePublicId,
    Sequence: p.sequence,
    Code: p.code,
    Name: p.name,
    CategoryPublicId: p.categoryPublicId,
    ConditionType: p.conditionType,
    ConditionExpression: p.conditionExpression,
    AmountType: p.amountType,
    FixedAmount: p.fixedAmount,
    Percentage: p.percentage,
    AmountExpression: p.amountExpression,
    DebitAccountPublicId: p.debitAccountPublicId,
    CreditAccountPublicId: p.creditAccountPublicId,
    AppearsOnPayslip: p.appearsOnPayslip,
  };
}

@Injectable({ providedIn: 'root' })
export class PayrollDomainService {
  private readonly http = inject(HttpClient);

  listCrud(endpoint: string, query: PayrollDomainListQuery): Observable<PayrollCrudPagedResult> {
    return this.http
      .get<ApiResponse<unknown>>(endpoint, { params: addListParams(new HttpParams(), query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedPayrollCrudResult(raw)));
  }

  getCrud(endpoint: string, publicId: string): Observable<PayrollCrudRow> {
    return this.http
      .get<ApiResponse<unknown>>(`${endpoint}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedPayrollCrudResult({ items: [raw] }).items[0] ?? {}));
  }

  createCrud(endpoint: string, row: PayrollCrudRow): Observable<void> {
    return this.http.post<ApiResponse<unknown>>(endpoint, toPascalBody(row)).pipe(map(unwrapVoidApiResponse));
  }

  updateCrud(endpoint: string, publicId: string, row: PayrollCrudRow): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${endpoint}/${encodeURIComponent(publicId)}`, toPascalBody(row))
      .pipe(map(unwrapVoidApiResponse));
  }

  deleteCrud(endpoint: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${endpoint}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapVoidApiResponse));
  }

  listSalaryStructures(query: PayrollDomainListQuery): Observable<PagedResult<SalaryStructureListItemDto>> {
    return this.http
      .get<ApiResponse<unknown>>('hr/salary-structures', { params: addListParams(new HttpParams(), query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedSalaryStructures(raw)));
  }

  getSalaryStructure(publicId: string): Observable<SalaryStructureDto> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/salary-structures/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalaryStructure(raw)));
  }

  createSalaryStructure(payload: { structureTypePublicId: string; name: string }): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>('hr/salary-structures', {
        StructureTypePublicId: payload.structureTypePublicId,
        Name: payload.name,
      })
      .pipe(map(unwrapVoidApiResponse));
  }

  updateSalaryStructure(publicId: string, payload: { structureTypePublicId: string; name: string }): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`hr/salary-structures/${encodeURIComponent(publicId)}`, {
        StructureTypePublicId: payload.structureTypePublicId,
        Name: payload.name,
      })
      .pipe(map(unwrapVoidApiResponse));
  }

  deleteSalaryStructure(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`hr/salary-structures/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapVoidApiResponse));
  }

  listSalaryRules(query: PayrollDomainListQuery): Observable<PagedResult<SalaryRuleDto>> {
    return this.http
      .get<ApiResponse<unknown>>('hr/salary-rules', { params: addListParams(new HttpParams(), query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedSalaryRules(raw)));
  }

  getSalaryRule(publicId: string): Observable<SalaryRuleDto> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/salary-rules/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalaryRule(raw)));
  }

  createSalaryRule(payload: SalaryRuleUpsertPayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>('hr/salary-rules', toSalaryRuleBody(payload))
      .pipe(map(unwrapVoidApiResponse));
  }

  updateSalaryRule(publicId: string, payload: SalaryRuleUpsertPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`hr/salary-rules/${encodeURIComponent(publicId)}`, toSalaryRuleBody(payload))
      .pipe(map(unwrapVoidApiResponse));
  }

  deleteSalaryRule(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`hr/salary-rules/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapVoidApiResponse));
  }

  listWorkEntries(query: WorkEntriesListQuery): Observable<PagedResult<WorkEntryDto>> {
    let params = addListParams(new HttpParams(), query);
    if (query.payrollRunPublicId?.trim()) params = params.set('PayrollRunPublicId', query.payrollRunPublicId.trim());
    if (query.employeePublicId?.trim()) params = params.set('EmployeePublicId', query.employeePublicId.trim());
    if (query.periodStart?.trim()) params = params.set('PeriodStart', query.periodStart.trim());
    if (query.periodEnd?.trim()) params = params.set('PeriodEnd', query.periodEnd.trim());
    if (query.workEntryTypePublicId?.trim()) {
      params = params.set('WorkEntryTypePublicId', query.workEntryTypePublicId.trim());
    }
    if (query.state) params = params.set('State', query.state);
    if (query.source) params = params.set('Source', query.source);
    return this.http
      .get<ApiResponse<unknown>>('hr/work-entries', { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePagedWorkEntries(raw)));
  }

  listPayrollRuleItems(runPublicId: string, query: PayrollDomainListQuery): Observable<PagedResult<PayrollRuleItemDto>> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/payroll-runs/${encodeURIComponent(runPublicId)}/items`, {
        params: addListParams(new HttpParams(), query),
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const result = normalizePagedPayrollCrudResult(raw);
          return {
            ...result,
            items: result.items.map((row) => normalizePayrollRuleItem(row)),
          };
        }),
      );
  }

  listPayrollRuleItemsByEmployee(runPublicId: string): Observable<PayrollRuleItemsByEmployeeDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`hr/payroll-runs/${encodeURIComponent(runPublicId)}/items/by-employee`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => (Array.isArray(raw) ? raw : [])),
        map((rows) => rows.map(normalizePayrollRuleItemsByEmployee)),
      );
  }

  getPayslip(runPublicId: string, employeePublicId: string): Observable<EmployeePayslipRedesignedDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `hr/payroll-runs/${encodeURIComponent(runPublicId)}/employees/${encodeURIComponent(employeePublicId)}/payslip`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeePayslipRedesigned(raw)));
  }

  generateWorkEntries(runPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`hr/payroll-runs/${encodeURIComponent(runPublicId)}/generate-work-entries`, {})
      .pipe(map(unwrapVoidApiResponse));
  }

  generatePayroll(runPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`hr/payroll-runs/${encodeURIComponent(runPublicId)}/generate-payroll`, {})
      .pipe(
        map(unwrapVoidApiResponse),
        catchError((err: unknown) =>
          this.http
            .post<ApiResponse<unknown>>(`hr/payroll-runs/${encodeURIComponent(runPublicId)}/generate-items`, {
              Source: 'PayrollRuleEngine',
              SkipExistingEmployees: true,
            })
            .pipe(map(unwrapVoidApiResponse), catchError(() => throwError(() => err))),
        ),
      );
  }
}
