import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { BranchLookupItem } from '../models/branch-lookup.model';

@Injectable({ providedIn: 'root' })
export class BranchLookupService {
  private readonly http = inject(HttpClient);

  /** Anonymous-friendly per docs (lookup permission column empty). */
  getLookup(): Observable<BranchLookupItem[]> {
    return this.http
      .get<ApiResponse<BranchLookupItem[]>>('branches/lookup')
      .pipe(map(unwrapApiResponse));
  }
}
