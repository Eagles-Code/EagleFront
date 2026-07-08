import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  EmployeeContractCreatePayload,
  EmployeeContractDetailDto,
  EmployeeContractListItemDto,
  EmployeeContractUpdatePayload,
  EmployeeContractsListQuery,
} from '../models/employee-contract.model';
import {
  extractCreatedEmployeeContractPublicId,
  normalizeEmployeeContractDetail,
  normalizePagedEmployeeContractResult,
} from './employee-contract-dto-normalize';

function toCreateBody(p: EmployeeContractCreatePayload): Record<string, unknown> {
  return {
    EmployeePublicId: p.employeePublicId,
    ContractType: p.contractType,
    StartDate: p.startDate,
    EndDate: p.endDate,
    // TODO(api): Confirm EmployeeContract salary structure payload name with backend.
    SalaryStructurePublicId: p.salaryStructurePublicId,
    BasicSalary: p.basicSalary,
    HousingAllowance: p.housingAllowance,
    TransportationAllowance: p.transportationAllowance,
  };
}

function toUpdateBody(p: EmployeeContractUpdatePayload): Record<string, unknown> {
  return {
    ...toCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class EmployeeContractsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/employee-contracts';

  listPaged(query: EmployeeContractsListQuery): Observable<PagedResult<EmployeeContractListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const branchId = query.branchPublicId?.trim();
    if (branchId) {
      params = params.set('BranchPublicId', branchId);
    }
    const empId = query.employeePublicId?.trim();
    if (empId) {
      params = params.set('EmployeePublicId', empId);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedEmployeeContractResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<EmployeeContractDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeeContractDetail(raw)));
  }

  create(body: EmployeeContractCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedEmployeeContractPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing contract id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: EmployeeContractUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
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
