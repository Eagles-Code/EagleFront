import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { CrmDashboardDto } from './crm-activity.model';
import { normalizeCrmDashboard } from './crm-activities-dto-normalize';

@Injectable({ providedIn: 'root' })
export class CrmDashboardService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/dashboard';

  getDashboard(): Observable<CrmDashboardDto> {
    return this.http.get<ApiResponse<unknown>>(this.base).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCrmDashboard(raw)),
    );
  }
}
