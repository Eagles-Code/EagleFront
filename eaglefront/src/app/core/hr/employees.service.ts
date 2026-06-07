import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  EmployeeCreatePayload,
  EmployeeDetailDto,
  EmployeeListItemDto,
  EmployeeLookupItemDto,
  EmployeeUpdatePayload,
  EmployeesListQuery,
} from '../models/employee.model';
import {
  extractCreatedEmployeePublicId,
  normalizeEmployeeDetail,
  normalizeEmployeeLookupList,
  normalizePagedEmployeeResult,
} from './employee-dto-normalize';

function toWriteBody(p: EmployeeCreatePayload | EmployeeUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    BranchPublicId: p.branchPublicId,
    FirstNameAr: p.firstNameAr,
    FirstNameEn: p.firstNameEn,
    LastNameAr: p.lastNameAr,
    LastNameEn: p.lastNameEn,
    Gender: p.gender,
    MaritalStatus: p.maritalStatus,
    HireDate: p.hireDate,
    EmploymentStatus: p.employmentStatus,
    BasicSalary: p.basicSalary,
    InsurableSalary: p.insurableSalary ?? null,
  };
  const userId = p.userPublicId?.trim();
  body['UserPublicId'] = userId || null;
  const deptId = p.departmentPublicId?.trim();
  body['DepartmentPublicId'] = deptId || null;
  const jtId = p.jobTitlePublicId?.trim();
  body['JobTitlePublicId'] = jtId || null;
  const nationalId = p.nationalId?.trim();
  body['NationalId'] = nationalId || null;
  body['BirthDate'] = p.birthDate || null;
  body['TerminationDate'] = p.terminationDate || null;
  body['IsSocialInsuranceEnrolled'] = p.isSocialInsuranceEnrolled ?? true;
  body['SocialInsuranceOverridePct'] = p.socialInsuranceOverridePct ?? null;
  body['IsHealthInsuranceEnrolled'] = p.isHealthInsuranceEnrolled ?? true;
  body['HealthInsuranceOverrideAmount'] = p.healthInsuranceOverrideAmount ?? null;
  body['HealthInsuranceOverridePct'] = p.healthInsuranceOverridePct ?? null;
  return body;
}

@Injectable({ providedIn: 'root' })
export class EmployeesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/employees';

  listPaged(query: EmployeesListQuery): Observable<PagedResult<EmployeeListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.includeDeleted !== undefined && query.includeDeleted !== null) {
      params = params.set('IncludeDeleted', String(query.includeDeleted));
    }
    const branchId = query.branchPublicId?.trim();
    if (branchId) {
      params = params.set('BranchPublicId', branchId);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedEmployeeResult(raw)),
    );
  }

  lookup(branchPublicId: string, includeDeleted = false): Observable<EmployeeLookupItemDto[]> {
    let params = new HttpParams().set('BranchPublicId', branchPublicId);
    if (includeDeleted) {
      params = params.set('IncludeDeleted', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeEmployeeLookupList(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<EmployeeDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeeDetail(raw)));
  }

  create(body: EmployeeCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toWriteBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedEmployeePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing employee id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: EmployeeUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toWriteBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
