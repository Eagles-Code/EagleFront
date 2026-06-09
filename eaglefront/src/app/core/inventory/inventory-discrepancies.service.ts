import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import {
  normalizeDiscrepancyDetail,
  normalizeDiscrepancyListItem,
} from './inventory-discrepancy-dto-normalize';
import type { DiscrepancyDetailDto, DiscrepancyListItemDto } from './inventory-discrepancy.model';

@Injectable({ providedIn: 'root' })
export class InventoryDiscrepanciesService {
  private readonly http = inject(HttpClient);

  list(): Observable<DiscrepancyListItemDto[]> {
    return this.http.get<ApiResponse<unknown>>('inventory/discrepancies').pipe(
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
