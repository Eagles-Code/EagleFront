import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeDashboard } from './dashboard-dto-normalize';
import type { DashboardDto } from './dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly base = 'dashboard';

  getDashboard(): Observable<DashboardDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeDashboard(raw)),
    );
  }

  getModuleDashboard(moduleKey: string): Observable<DashboardDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/modules/${encodeURIComponent(moduleKey)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeDashboard(raw)),
    );
  }
}
