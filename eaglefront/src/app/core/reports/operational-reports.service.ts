import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

/** Query params sent to operational report endpoints (camelCase API query names). */
export type OperationalReportParams = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class OperationalReportsService {
  private readonly http = inject(HttpClient);

  run(endpoint: string, params: OperationalReportParams): Observable<unknown> {
    const httpParams = this.toHttpParams(params);
    return this.http
      .get<ApiResponse<unknown>>(endpoint, { params: httpParams })
      .pipe(map(unwrapApiResponse));
  }

  private toHttpParams(params: OperationalReportParams): HttpParams {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === null || value === undefined || value === '') {
        continue;
      }
      httpParams = httpParams.set(key, String(value));
    }
    return httpParams;
  }
}
