import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  EmployeePayrollItemDto,
  EmployeePayrollItemsListQuery,
} from '../models/employee-payroll-item.model';
import { normalizePagedEmployeePayrollItemResult } from './employee-payroll-item-dto-normalize';

@Injectable({ providedIn: 'root' })
export class EmployeePayrollItemsService {
  private readonly http = inject(HttpClient);

  listByEmployee(
    employeePublicId: string,
    query: EmployeePayrollItemsListQuery,
  ): Observable<PagedResult<EmployeePayrollItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const from = query.fromDate?.trim();
    if (from) {
      params = params.set('fromDate', from);
    }
    const to = query.toDate?.trim();
    if (to) {
      params = params.set('toDate', to);
    }
    return this.http
      .get<ApiResponse<unknown>>(
        `hr/employees/${encodeURIComponent(employeePublicId)}/payroll-items`,
        { params },
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizePagedEmployeePayrollItemResult(raw)),
      );
  }
}
