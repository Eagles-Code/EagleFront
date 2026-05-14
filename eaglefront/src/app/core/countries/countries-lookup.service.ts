import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { CodeLookupItem } from '../models/code-lookup.model';
import { normalizeCodeLookupItem } from '../organizations/organization-dto-normalize';

@Injectable({ providedIn: 'root' })
export class CountriesLookupService {
  private readonly http = inject(HttpClient);

  /** `GET /api/countries/lookup` — docs/02-CORE-SETUP.md §3 Countries. */
  getLookup(): Observable<CodeLookupItem[]> {
    return this.fetchList('countries/lookup').pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.fetchList('core/countries/lookup');
        }
        return throwError(() => err);
      }),
    );
  }

  private fetchList(path: string): Observable<CodeLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map((res) => extractApiList<unknown>(res).map((row) => normalizeCodeLookupItem(row))),
    );
  }
}
