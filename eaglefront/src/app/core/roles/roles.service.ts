import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { RoleSummary } from '../models/identity.model';
import { environment } from '../../../environments/environment';

/**
 * Assignable roles list — primary path from `environment.apiPaths.rolesList`
 * (docs/01 Auth-Identity); falls back to the alternate route on HTTP 404.
 */
@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);

  list(): Observable<RoleSummary[]> {
    const primary = environment.apiPaths.rolesList;
    const alternate = primary === 'identity/roles' ? 'roles' : 'identity/roles';
    return this.fetchList(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404 && alternate !== primary) {
          return this.fetchList(alternate);
        }
        return throwError(() => err);
      }),
    );
  }

  private fetchList(path: string): Observable<RoleSummary[]> {
    return this.http.get<ApiResponse<unknown>>(path).pipe(map((res) => extractApiList<RoleSummary>(res)));
  }
}
