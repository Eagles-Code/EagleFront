import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export interface DiscrepancyListItemDto {
  publicId: string;
  code: string;
  status: number;
  resolutionType?: number | null;
  detectedAt: string;
  transferPublicId: string;
  transferCode: string;
}

@Injectable({ providedIn: 'root' })
export class InventoryDiscrepanciesService {
  private readonly http = inject(HttpClient);

  list(): Observable<DiscrepancyListItemDto[]> {
    return this.http
      .get<ApiResponse<DiscrepancyListItemDto[]>>('inventory/discrepancies')
      .pipe(map((res) => extractApiList<DiscrepancyListItemDto>(res)));
  }

  investigate(publicId: string, comment?: string): Observable<void> {
    return this.http
      .post<unknown>(`inventory/discrepancies/${publicId}/investigate`, { Comment: comment, comment })
      .pipe(map(() => undefined));
  }

  resolve(publicId: string, resolutionType: number, resolutionNotes?: string): Observable<void> {
    return this.http
      .post<unknown>(`inventory/discrepancies/${publicId}/resolve`, {
        ResolutionType: resolutionType,
        resolutionType,
        ResolutionNotes: resolutionNotes,
        resolutionNotes,
      })
      .pipe(map(() => undefined));
  }
}
