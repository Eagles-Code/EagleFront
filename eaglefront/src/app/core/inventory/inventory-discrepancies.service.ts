import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import {
  normalizeDiscrepancyDetail,
  normalizeDiscrepancyListItem,
} from './inventory-discrepancy-dto-normalize';
import type {
  DiscrepanciesListQuery,
  DiscrepancyDetailDto,
  DiscrepancyListItemDto,
} from './inventory-discrepancy.model';

@Injectable({ providedIn: 'root' })
export class InventoryDiscrepanciesService {
  private readonly http = inject(HttpClient);

  list(query: DiscrepanciesListQuery = {}): Observable<DiscrepancyListItemDto[]> {
    let params = new HttpParams();
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>('inventory/discrepancies', { params }).pipe(
      map((res) => extractApiList<unknown>(res).map(normalizeDiscrepancyListItem)),
    );
  }

  getByPublicId(publicId: string): Observable<DiscrepancyDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`inventory/discrepancies/${publicId}`).pipe(
      map((res) => normalizeDiscrepancyDetail(unwrapApiResponse(res))),
    );
  }

  investigate(publicId: string, comment?: string): Observable<void> {
    return this.http
      .post<unknown>(`inventory/discrepancies/${publicId}/investigate`, { comment: comment ?? null })
      .pipe(map(() => undefined));
  }

  resolve(publicId: string, resolutionType: number, resolutionNotes?: string): Observable<void> {
    return this.http
      .post<unknown>(`inventory/discrepancies/${publicId}/resolve`, {
        resolutionType,
        resolutionNotes: resolutionNotes ?? null,
      })
      .pipe(map(() => undefined));
  }
}
