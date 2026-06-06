import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export interface HrReportDateRangeQuery {
  branchPublicId: string;
  from: string;
  to: string;
}

export interface HrReportAsOfQuery {
  branchPublicId: string;
  asOf?: string | null;
}

export interface HrLeaveByTypeQuery extends HrReportDateRangeQuery {
  approvedOnly?: boolean;
}

export interface HrContractExpiryQuery {
  branchPublicId: string;
  horizonDays: number;
  asOf?: string | null;
}

@Injectable({ providedIn: 'root' })
export class HrReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'reports/hr';

  attendanceSummary(q: HrReportDateRangeQuery): Observable<unknown> {
    return this.get('attendance-summary', q);
  }

  attendanceByEmployee(q: HrReportDateRangeQuery): Observable<unknown> {
    return this.get('attendance-by-employee', q);
  }

  leaveSummary(q: HrReportDateRangeQuery): Observable<unknown> {
    return this.get('leave-summary', q);
  }

  leaveByLeaveType(q: HrLeaveByTypeQuery): Observable<unknown> {
    let params = this.dateParams(q);
    if (q.approvedOnly !== undefined) {
      params = params.set('approvedOnly', String(q.approvedOnly));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/leave-by-leave-type`, { params })
      .pipe(map(unwrapApiResponse));
  }

  payrollSummary(q: HrReportDateRangeQuery): Observable<unknown> {
    return this.get('payroll-summary', q);
  }

  payrollByItemType(q: HrReportDateRangeQuery): Observable<unknown> {
    return this.get('payroll-by-item-type', q);
  }

  workforceSummary(q: HrReportAsOfQuery): Observable<unknown> {
    return this.getAsOf('workforce-summary', q);
  }

  salaryByDepartment(q: HrReportAsOfQuery): Observable<unknown> {
    return this.getAsOf('salary-by-department', q);
  }

  contractExpiry(q: HrContractExpiryQuery): Observable<unknown> {
    let params = new HttpParams()
      .set('branchPublicId', q.branchPublicId.trim())
      .set('horizonDays', String(q.horizonDays));
    if (q.asOf?.trim()) {
      params = params.set('asOf', q.asOf.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/contract-expiry`, { params })
      .pipe(map(unwrapApiResponse));
  }

  private get(path: string, q: HrReportDateRangeQuery): Observable<unknown> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${path}`, { params: this.dateParams(q) })
      .pipe(map(unwrapApiResponse));
  }

  private getAsOf(path: string, q: HrReportAsOfQuery): Observable<unknown> {
    let params = new HttpParams().set('branchPublicId', q.branchPublicId.trim());
    if (q.asOf?.trim()) {
      params = params.set('asOf', q.asOf.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${path}`, { params })
      .pipe(map(unwrapApiResponse));
  }

  private dateParams(q: HrReportDateRangeQuery): HttpParams {
    return new HttpParams()
      .set('branchPublicId', q.branchPublicId.trim())
      .set('from', q.from.trim())
      .set('to', q.to.trim());
  }
}
