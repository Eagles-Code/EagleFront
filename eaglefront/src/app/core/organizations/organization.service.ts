import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type { CodeLookupItem } from '../models/code-lookup.model';
import type { OrganizationDetailDto } from '../models/organization.model';
import { environment } from '../../../environments/environment';
import { normalizeCodeLookupItem, normalizeOrganizationDetail } from './organization-dto-normalize';

@Injectable({ providedIn: 'root' })
export class OrganizationService {
  private readonly http = inject(HttpClient);

  getLookup(): Observable<CodeLookupItem[]> {
    const primary = environment.apiPaths.organizationsLookup;
    const alternate = primary.includes('core/') ? 'organizations/lookup' : 'core/organizations/lookup';
    return this.fetchLookup(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404 && alternate !== primary) {
          return this.fetchLookup(alternate);
        }
        return throwError(() => err);
      }),
    );
  }

  getDetail(publicId: string): Observable<OrganizationDetailDto> {
    const primary = `organizations/${encodeURIComponent(publicId)}`;
    const alternate = `core/organizations/${encodeURIComponent(publicId)}`;
    return this.fetchDetail(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.fetchDetail(alternate);
        }
        return throwError(() => err);
      }),
    );
  }

  update(publicId: string, body: FormData): Observable<void> {
    const primary = `organizations/${encodeURIComponent(publicId)}`;
    const alternate = `core/organizations/${encodeURIComponent(publicId)}`;
    return this.putForm(primary, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.putForm(alternate, body);
        }
        return throwError(() => err);
      }),
    );
  }

  private fetchLookup(path: string): Observable<CodeLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map((res) => extractApiList<unknown>(res).map((row) => normalizeCodeLookupItem(row))),
    );
  }

  private fetchDetail(path: string): Observable<OrganizationDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(path)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOrganizationDetail(raw)));
  }

  private putForm(path: string, body: FormData): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, body).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
