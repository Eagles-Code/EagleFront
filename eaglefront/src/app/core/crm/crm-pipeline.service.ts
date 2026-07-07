import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { PipelineStageListItemDto } from './crm-opportunity.model';
import { normalizePipelineStageList } from './crm-opportunities-dto-normalize';

@Injectable({ providedIn: 'root' })
export class CrmPipelineService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/pipeline';

  listStages(includeInactive = false): Observable<PipelineStageListItemDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/stages`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePipelineStageList(raw)),
    );
  }
}
