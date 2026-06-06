import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

export interface PerformanceReviewRow {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  cycleType: number;
  year: number;
  score: number | null;
  status: number;
}

@Injectable({ providedIn: 'root' })
export class HrPerformanceService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/performance-reviews';

  list(pageNumber: number, pageSize: number, search = ''): Observable<PagedResult<PerformanceReviewRow>> {
    let params = new HttpParams().set('PageNumber', String(pageNumber)).set('PageSize', String(pageSize));
    if (search.trim()) params = params.set('Search', search.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => this.page(raw)),
    );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(() => undefined));
  }

  private page(raw: unknown): PagedResult<PerformanceReviewRow> {
    const o = raw as Record<string, unknown>;
    const items = (Array.isArray(o['items']) ? o['items'] : Array.isArray(o['Items']) ? o['Items'] : []).map((r) => this.row(r));
    return {
      items,
      totalCount: Number(o['totalCount'] ?? o['TotalCount'] ?? 0),
      pageNumber: Number(o['pageNumber'] ?? o['PageNumber'] ?? 1),
      pageSize: Number(o['pageSize'] ?? o['PageSize'] ?? 10),
      totalPages: Number(o['totalPages'] ?? o['TotalPages'] ?? 1),
    };
  }

  private row(raw: unknown): PerformanceReviewRow {
    const o = raw as Record<string, unknown>;
    return {
      publicId: String(o['publicId'] ?? o['PublicId'] ?? ''),
      employeePublicId: String(o['employeePublicId'] ?? o['EmployeePublicId'] ?? ''),
      employeeCode: String(o['employeeCode'] ?? o['EmployeeCode'] ?? ''),
      employeeNameAr: String(o['employeeNameAr'] ?? o['EmployeeNameAr'] ?? ''),
      employeeNameEn: String(o['employeeNameEn'] ?? o['EmployeeNameEn'] ?? ''),
      cycleType: Number(o['cycleType'] ?? o['CycleType'] ?? 1),
      year: Number(o['year'] ?? o['Year'] ?? 0),
      score: o['score'] != null || o['Score'] != null ? Number(o['score'] ?? o['Score']) : null,
      status: Number(o['status'] ?? o['Status'] ?? 1),
    };
  }
}
