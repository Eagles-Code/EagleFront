import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ForecastReportDto,
  PipelineStageDurationReportDto,
  SalesFunnelReportDto,
  SalesRepPerformanceReportDto,
} from './crm-activity.model';
import {
  normalizeForecastReport,
  normalizePipelineStageDurationReport,
  normalizeSalesFunnelReport,
  normalizeSalesRepPerformanceReport,
} from './crm-activities-dto-normalize';

export interface CrmReportQuery {
  fromUtc?: string | null;
  toUtc?: string | null;
  ownerSalesRepresentativePublicId?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CrmReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/reports';

  getFunnel(query: CrmReportQuery = {}): Observable<SalesFunnelReportDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/funnel`, { params: this.toParams(query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesFunnelReport(raw)));
  }

  getForecast(query: CrmReportQuery = {}): Observable<ForecastReportDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/forecast`, { params: this.toParams(query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeForecastReport(raw)));
  }

  getRepPerformance(query: Pick<CrmReportQuery, 'fromUtc' | 'toUtc'> = {}): Observable<SalesRepPerformanceReportDto> {
    let params = new HttpParams();
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/rep-performance`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesRepPerformanceReport(raw)));
  }

  getStageDuration(query: CrmReportQuery = {}): Observable<PipelineStageDurationReportDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/stage-duration`, { params: this.toParams(query) })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePipelineStageDurationReport(raw)));
  }

  private toParams(query: CrmReportQuery): HttpParams {
    let params = new HttpParams();
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    if (query.ownerSalesRepresentativePublicId?.trim()) {
      params = params.set('OwnerSalesRepresentativePublicId', query.ownerSalesRepresentativePublicId.trim());
    }
    return params;
  }
}
