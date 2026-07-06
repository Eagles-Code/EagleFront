import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { DepreciationPreviewDto } from './fixed-asset.model';
import { extractCreatedPublicId, normalizeDepreciationPreview } from './fixed-assets-dto-normalize';
import { ApiBusinessError } from '../errors/api-business.error';

@Injectable({ providedIn: 'root' })
export class FixedAssetDepreciationService {
  private readonly http = inject(HttpClient);
  private readonly base = 'fixed-assets/depreciation';

  preview(branchPublicId: string, accountingPeriodPublicId: string): Observable<DepreciationPreviewDto> {
    const params = new HttpParams()
      .set('BranchPublicId', branchPublicId)
      .set('AccountingPeriodPublicId', accountingPeriodPublicId);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/preview`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeDepreciationPreview(raw)),
    );
  }

  runBatch(branchPublicId: string, accountingPeriodPublicId: string): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/batches/run`, {
        BranchPublicId: branchPublicId,
        branchPublicId,
        AccountingPeriodPublicId: accountingPeriodPublicId,
        accountingPeriodPublicId,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) throw new ApiBusinessError('Missing depreciation batch id in response', null, null);
          return id;
        }),
      );
  }

  approveBatch(batchPublicId: string, rowVersion?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/batches/${encodeURIComponent(batchPublicId)}/approve`, {
        RowVersion: rowVersion ?? null,
        rowVersion: rowVersion ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  postBatch(batchPublicId: string, idempotencyKey?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/batches/${encodeURIComponent(batchPublicId)}/post`, {
        IdempotencyKey: idempotencyKey ?? null,
        idempotencyKey: idempotencyKey ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
