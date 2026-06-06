import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';

export interface TrainingRecordRow {
  publicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  titleAr: string;
  titleEn: string;
  status: number;
  startDate: string | null;
}

@Injectable({ providedIn: 'root' })
export class HrTrainingService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/training-records';

  list(pageNumber: number, pageSize: number): Observable<PagedResult<TrainingRecordRow>> {
    const params = new HttpParams().set('PageNumber', String(pageNumber)).set('PageSize', String(pageSize));
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(map(unwrapApiResponse), map((raw) => this.page(raw)));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(() => undefined));
  }

  private page(raw: unknown): PagedResult<TrainingRecordRow> {
    const o = raw as Record<string, unknown>;
    const items = (Array.isArray(o['items']) ? o['items'] : Array.isArray(o['Items']) ? o['Items'] : []).map((r) => {
      const x = r as Record<string, unknown>;
      return {
        publicId: String(x['publicId'] ?? x['PublicId'] ?? ''),
        employeeCode: String(x['employeeCode'] ?? x['EmployeeCode'] ?? ''),
        employeeNameAr: String(x['employeeNameAr'] ?? x['EmployeeNameAr'] ?? ''),
        employeeNameEn: String(x['employeeNameEn'] ?? x['EmployeeNameEn'] ?? ''),
        titleAr: String(x['titleAr'] ?? x['TitleAr'] ?? ''),
        titleEn: String(x['titleEn'] ?? x['TitleEn'] ?? ''),
        status: Number(x['status'] ?? x['Status'] ?? 1),
        startDate: x['startDate'] || x['StartDate'] ? String(x['startDate'] ?? x['StartDate']) : null,
      };
    });
    return { items, totalCount: Number(o['totalCount'] ?? o['TotalCount'] ?? 0), pageNumber: 1, pageSize: 50, totalPages: 1 };
  }
}
