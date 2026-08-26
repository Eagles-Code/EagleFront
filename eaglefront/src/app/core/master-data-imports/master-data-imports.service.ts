import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { MasterDataImportBatchDetailDto } from '../models/master-data-import.model';
import type { DataImportEntityRoute } from './data-import-entity.config';
import {
  normalizeMasterDataImportBatchDetail,
  normalizeMasterDataImportUploadResult,
} from './master-data-import-dto-normalize';

@Injectable({ providedIn: 'root' })
export class MasterDataImportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'master-data-imports';

  downloadTemplate(entityType: DataImportEntityRoute): Observable<Blob> {
    return this.http.get(`${this.base}/${encodeURIComponent(entityType)}/template`, {
      responseType: 'blob',
    });
  }

  upload(
    entityType: DataImportEntityRoute,
    file: File,
    branchPublicId?: string | null,
  ): Observable<string> {
    const form = new FormData();
    form.append('File', file, file.name);
    if (branchPublicId?.trim()) {
      form.append('BranchPublicId', branchPublicId.trim());
    }
    return this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(entityType)}/upload`, form).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeMasterDataImportUploadResult(raw).batchPublicId),
    );
  }

  getBatch(entityType: DataImportEntityRoute, batchPublicId: string): Observable<MasterDataImportBatchDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(entityType)}/${encodeURIComponent(batchPublicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMasterDataImportBatchDetail(raw)));
  }

  commit(entityType: DataImportEntityRoute, batchPublicId: string): Observable<MasterDataImportBatchDetailDto> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(entityType)}/${encodeURIComponent(batchPublicId)}/commit`,
        {},
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMasterDataImportBatchDetail(raw)));
  }

  cancel(entityType: DataImportEntityRoute, batchPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(entityType)}/${encodeURIComponent(batchPublicId)}/cancel`,
        {},
      )
      .pipe(map(unwrapApiResponse), map(() => undefined));
  }
}
