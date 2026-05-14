import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { CodeLookupItem } from '../models/code-lookup.model';
import { environment } from '../../../environments/environment';
import { normalizeCodeLookupItem } from '../organizations/organization-dto-normalize';

@Injectable({ providedIn: 'root' })
export class CurrencyLookupService {
  private readonly http = inject(HttpClient);

  getLookup(): Observable<CodeLookupItem[]> {
    const primary = environment.apiPaths.currenciesLookup;
    const alternate = primary.includes('core/') ? 'currencies/lookup' : 'core/currencies/lookup';
    return this.fetchList(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404 && alternate !== primary) {
          return this.fetchList(alternate);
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
