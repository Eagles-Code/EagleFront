import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';

export interface SalesRepresentativeListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  defaultCommissionPercent: number;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class SalesRepresentativesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/representatives';

  list(activeOnly = true): Observable<SalesRepresentativeListItemDto[]> {
    const params = new HttpParams().set('activeOnly', String(activeOnly));
    return this.http.get<ApiResponse<SalesRepresentativeListItemDto[]>>(this.base, { params }).pipe(
      map((res) => unwrapApiResponse(res) ?? []),
    );
  }

  create(payload: {
    code: string;
    nameAr: string;
    nameEn: string;
    defaultCommissionPercent: number;
    userPublicId?: string | null;
    branchPublicId?: string | null;
  }): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(this.base, {
        Code: payload.code,
        code: payload.code,
        NameAr: payload.nameAr,
        nameAr: payload.nameAr,
        NameEn: payload.nameEn,
        nameEn: payload.nameEn,
        DefaultCommissionPercent: payload.defaultCommissionPercent,
        defaultCommissionPercent: payload.defaultCommissionPercent,
        UserPublicId: payload.userPublicId ?? null,
        userPublicId: payload.userPublicId ?? null,
        BranchPublicId: payload.branchPublicId ?? null,
        branchPublicId: payload.branchPublicId ?? null,
        IsActive: true,
        isActive: true,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }
}
