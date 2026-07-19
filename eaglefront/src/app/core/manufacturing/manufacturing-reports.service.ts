import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeOeeDashboard } from './oee-report-dto-normalize';
import { normalizeProductionPerformanceDashboard } from './production-performance-dashboard-dto-normalize';
import { normalizeProductionVarianceDashboard } from './production-variance-report-dto-normalize';
import { normalizeTraceabilityReportRows } from './traceability-report-dto-normalize';
import type { OeeDashboardDto, OeeReportQuery } from './oee-report.model';
import type {
  ProductionDashboardPeriodDays,
  ProductionPerformanceDashboardDto,
} from './production-performance-dashboard.model';
import {
  ProductionVarianceStatusGroup,
  type ProductionVarianceDashboardDto,
  type ProductionVarianceReportQuery,
} from './production-variance-report.model';
import type {
  TraceabilityReportQuery,
  TraceabilityReportRowDto,
} from './traceability-report.model';

@Injectable({ providedIn: 'root' })
export class ManufacturingReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'manufacturing/reports';

  getProductionVarianceReport(
    query: ProductionVarianceReportQuery,
  ): Observable<ProductionVarianceDashboardDto> {
    let params = new HttpParams()
      .set('BranchPublicId', query.branchPublicId.trim())
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 10))
      .set(
        'StatusGroup',
        String(query.statusGroup ?? ProductionVarianceStatusGroup.Completed),
      );

    if (query.fromDate?.trim()) {
      params = params.set('FromDate', query.fromDate.trim());
    }
    if (query.toDate?.trim()) {
      params = params.set('ToDate', query.toDate.trim());
    }
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }

    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/production-variance`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeProductionVarianceDashboard(raw)),
      );
  }

  getOeeDashboard(query: OeeReportQuery): Observable<OeeDashboardDto> {
    let params = new HttpParams()
      .set('BranchPublicId', query.branchPublicId.trim())
      .set('FromDate', query.fromDate.trim())
      .set('ToDate', query.toDate.trim())
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 10));

    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }

    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/oee-dashboard`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOeeDashboard(raw)));
  }

  getTraceabilityReport(query: TraceabilityReportQuery): Observable<TraceabilityReportRowDto[]> {
    let params = new HttpParams().set('BranchPublicId', query.branchPublicId.trim());

    if (query.batchPublicId?.trim()) {
      params = params.set('BatchPublicId', query.batchPublicId.trim());
    }
    if (query.productPublicId?.trim()) {
      params = params.set('ProductPublicId', query.productPublicId.trim());
    }
    if (query.fromDate?.trim()) {
      params = params.set('FromDate', query.fromDate.trim());
    }
    if (query.toDate?.trim()) {
      params = params.set('ToDate', query.toDate.trim());
    }

    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/traceability`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTraceabilityReportRows(raw)));
  }

  getProductionPerformanceDashboard(
    branchPublicId: string,
    periodDays: ProductionDashboardPeriodDays = 30,
  ): Observable<ProductionPerformanceDashboardDto> {
    const params = new HttpParams()
      .set('BranchPublicId', branchPublicId.trim())
      .set('PeriodDays', String(periodDays));

    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/production-performance-dashboard`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeProductionPerformanceDashboard(raw)),
      );
  }
}
