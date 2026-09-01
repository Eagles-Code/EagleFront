import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

export interface DisciplinaryRow {
  publicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  actionType: number;
  actionDate: string;
  reason: string;
}

export interface HrDisciplinaryListQuery {
  pageNumber: number;
  pageSize: number;
  fromUtc?: string | null;
  toUtc?: string | null;
}

@Injectable({ providedIn: 'root' })
export class HrDisciplinaryService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/disciplinary-actions';

  list(query: HrDisciplinaryListQuery): Observable<PagedResult<DisciplinaryRow>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(map(unwrapApiResponse), map((raw) => this.page(raw)));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(() => undefined));
  }

  private page(raw: unknown): PagedResult<DisciplinaryRow> {
    const o = raw as Record<string, unknown>;
    const items = (Array.isArray(o['items']) ? o['items'] : Array.isArray(o['Items']) ? o['Items'] : []).map((r) => {
      const x = r as Record<string, unknown>;
      return {
        publicId: String(x['publicId'] ?? x['PublicId'] ?? ''),
        employeeCode: String(x['employeeCode'] ?? x['EmployeeCode'] ?? ''),
        employeeNameAr: String(x['employeeNameAr'] ?? x['EmployeeNameAr'] ?? ''),
        employeeNameEn: String(x['employeeNameEn'] ?? x['EmployeeNameEn'] ?? ''),
        actionType: Number(x['actionType'] ?? x['ActionType'] ?? 1),
        actionDate: String(x['actionDate'] ?? x['ActionDate'] ?? ''),
        reason: String(x['reason'] ?? x['Reason'] ?? ''),
      };
    });
    return { items, totalCount: Number(o['totalCount'] ?? o['TotalCount'] ?? 0), pageNumber: 1, pageSize: 50, totalPages: 1 };
  }
}
