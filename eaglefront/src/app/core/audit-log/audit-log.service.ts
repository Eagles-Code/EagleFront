import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { normalizePagedAuditLogResult } from './audit-log-dto-normalize';
import type { AuditLogListQuery, AuditLogExportQuery, AuditLogRowDto } from './audit-log.model';

@Injectable({ providedIn: 'root' })
export class AuditLogService {
  private readonly http = inject(HttpClient);

  listPaged(query: AuditLogListQuery): Observable<PagedResult<AuditLogRowDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));

    if (query.fromDate?.trim()) {
      params = params.set('from', query.fromDate.trim());
    }
    if (query.toDate?.trim()) {
      params = params.set('to', query.toDate.trim());
    }
    if (query.branchPublicId?.trim()) {
      params = params.set('branchPublicId', query.branchPublicId.trim());
    }
    if (query.userPublicId?.trim()) {
      params = params.set('userPublicId', query.userPublicId.trim());
    }
    if (query.entityName?.trim()) {
      params = params.set('entityName', query.entityName.trim());
    }
    if (query.actionType) {
      params = params.set('actionType', query.actionType);
    }

    return this.http
      .get<ApiResponse<unknown>>('reports/audit-log', { params })
      .pipe(map((res) => normalizePagedAuditLogResult(unwrapApiResponse(res))));
  }

  exportExcel(query: AuditLogExportQuery): Observable<Blob> {
    let params = new HttpParams().set('locale', query.locale);

    if (query.fromDate?.trim()) {
      params = params.set('from', query.fromDate.trim());
    }
    if (query.toDate?.trim()) {
      params = params.set('to', query.toDate.trim());
    }
    if (query.branchPublicId?.trim()) {
      params = params.set('branchPublicId', query.branchPublicId.trim());
    }
    if (query.userPublicId?.trim()) {
      params = params.set('userPublicId', query.userPublicId.trim());
    }
    if (query.entityName?.trim()) {
      params = params.set('entityName', query.entityName.trim());
    }
    if (query.actionType) {
      params = params.set('actionType', query.actionType);
    }

    return this.http.get('reports/audit-log/export', {
      params,
      responseType: 'blob',
    });
  }
}
