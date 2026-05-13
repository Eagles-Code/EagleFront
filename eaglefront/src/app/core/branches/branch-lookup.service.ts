import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { BranchLookupItem } from '../models/branch-lookup.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class BranchLookupService {
  private readonly http = inject(HttpClient);

  /**
   * Public branch directory — primary path from `environment.apiPaths.branchesLookup`
   * (docs/02 Core); falls back to the alternate route on HTTP 404.
   */
  getLookup(): Observable<BranchLookupItem[]> {
    const primary = environment.apiPaths.branchesLookup;
    const alternate = primary.includes('core/') ? 'branches/lookup' : 'core/branches/lookup';
    return this.fetchList(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404 && alternate !== primary) {
          return this.fetchList(alternate);
        }
        return throwError(() => err);
      }),
    );
  }

  private fetchList(path: string): Observable<BranchLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(path).pipe(map((res) => extractApiList<BranchLookupItem>(res)));
  }
}
