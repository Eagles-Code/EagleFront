import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  AssetDashboardDto,
  DisposeAssetPayload,
  DisposeAssetPreviewDto,
  FixedAssetAttachmentDto,
  FixedAssetCreatePayload,
  FixedAssetDetailDto,
  FixedAssetListItemDto,
  FixedAssetUpdatePayload,
  FixedAssetsListQuery,
  TransferAssetPayload,
} from './fixed-asset.model';
import {
  extractCreatedPublicId,
  normalizeAssetDashboard,
  normalizeDisposeAssetPreview,
  normalizeFixedAssetAttachment,
  normalizeFixedAssetDetail,
  normalizePagedFixedAssetResult,
} from './fixed-assets-dto-normalize';

@Injectable({ providedIn: 'root' })
export class FixedAssetsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'fixed-assets';

  listPaged(query: FixedAssetsListQuery): Observable<{ items: FixedAssetListItemDto[]; totalCount: number; pageNumber: number; pageSize: number }> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.assetCategoryPublicId?.trim()) {
      params = params.set('AssetCategoryPublicId', query.assetCategoryPublicId.trim());
    }
    if (query.costCenterPublicId?.trim()) params = params.set('CostCenterPublicId', query.costCenterPublicId.trim());
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedFixedAssetResult(raw)),
    );
  }

  getDashboard(branchPublicId?: string | null): Observable<AssetDashboardDto> {
    let params = new HttpParams();
    if (branchPublicId?.trim()) params = params.set('BranchPublicId', branchPublicId.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/dashboard`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeAssetDashboard(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<FixedAssetDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeFixedAssetDetail(raw)),
    );
  }

  create(payload: FixedAssetCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, this.toCreateBody(payload)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) throw new ApiBusinessError('Missing fixed asset id in response', null, null);
        return id;
      }),
    );
  }

  update(publicId: string, payload: FixedAssetUpdatePayload): Observable<void> {
    return this.http
      .put<unknown>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        publicId,
        ...this.toUpdateBody(payload),
      })
      .pipe(map(() => undefined));
  }

  activate(publicId: string, rowVersion?: string | null): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/activate`, {
        RowVersion: rowVersion ?? null,
        rowVersion: rowVersion ?? null,
      })
      .pipe(map(() => undefined));
  }

  postAcquisitionJournal(publicId: string, rowVersion?: string | null): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/post-acquisition`, {
        RowVersion: rowVersion ?? null,
        rowVersion: rowVersion ?? null,
      })
      .pipe(map(() => undefined));
  }

  transfer(publicId: string, payload: TransferAssetPayload): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/transfer`, {
        ToBranchPublicId: payload.toBranchPublicId,
        toBranchPublicId: payload.toBranchPublicId,
        ToCostCenterPublicId: payload.toCostCenterPublicId,
        toCostCenterPublicId: payload.toCostCenterPublicId,
        TransferDate: payload.transferDate,
        transferDate: payload.transferDate,
        Reason: payload.reason ?? null,
        reason: payload.reason ?? null,
        Notes: payload.notes ?? null,
        notes: payload.notes ?? null,
        RowVersion: payload.rowVersion ?? null,
        rowVersion: payload.rowVersion ?? null,
      })
      .pipe(map(() => undefined));
  }

  dispose(publicId: string, payload: DisposeAssetPayload): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/dispose`, {
        DisposalDate: payload.disposalDate,
        disposalDate: payload.disposalDate,
        DisposalAmount: payload.disposalAmount,
        disposalAmount: payload.disposalAmount,
        ProceedsAccountPublicId: payload.proceedsAccountPublicId ?? null,
        proceedsAccountPublicId: payload.proceedsAccountPublicId ?? null,
        Reason: payload.reason ?? null,
        reason: payload.reason ?? null,
        Notes: payload.notes ?? null,
        notes: payload.notes ?? null,
        RowVersion: payload.rowVersion ?? null,
        rowVersion: payload.rowVersion ?? null,
        IdempotencyKey: payload.idempotencyKey ?? null,
        idempotencyKey: payload.idempotencyKey ?? null,
      })
      .pipe(map(() => undefined));
  }

  previewDispose(
    publicId: string,
    disposalDate: string,
    disposalAmount: number,
    proceedsAccountPublicId?: string | null,
  ): Observable<DisposeAssetPreviewDto> {
    let params = new HttpParams()
      .set('disposalDate', disposalDate)
      .set('DisposalDate', disposalDate)
      .set('disposalAmount', String(disposalAmount))
      .set('DisposalAmount', String(disposalAmount));
    if (proceedsAccountPublicId?.trim()) {
      params = params.set('proceedsAccountPublicId', proceedsAccountPublicId.trim());
      params = params.set('ProceedsAccountPublicId', proceedsAccountPublicId.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/dispose/preview`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeDisposeAssetPreview(raw)),
      );
  }

  listAttachments(publicId: string): Observable<FixedAssetAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeFixedAssetAttachment(row))),
      );
  }

  uploadAttachment(publicId: string, file: File, displayName?: string | null): Observable<void> {
    const form = new FormData();
    form.append('file', file);
    if (displayName?.trim()) form.append('displayName', displayName.trim());
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/attachments`, form)
      .pipe(map(() => undefined));
  }

  deleteAttachment(publicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<unknown>(
        `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map(() => undefined));
  }

  attachmentDownloadUrl(publicId: string, attachmentPublicId: string): string {
    return `api/${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`;
  }

  private toCreateBody(payload: FixedAssetCreatePayload): Record<string, unknown> {
    return {
      NameAr: payload.nameAr,
      nameAr: payload.nameAr,
      NameEn: payload.nameEn,
      nameEn: payload.nameEn,
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      CostCenterPublicId: payload.costCenterPublicId,
      costCenterPublicId: payload.costCenterPublicId,
      AssetCategoryPublicId: payload.assetCategoryPublicId,
      assetCategoryPublicId: payload.assetCategoryPublicId,
      AcquisitionDate: payload.acquisitionDate,
      acquisitionDate: payload.acquisitionDate,
      AcquisitionCost: payload.acquisitionCost,
      acquisitionCost: payload.acquisitionCost,
      SalvageValue: payload.salvageValue,
      salvageValue: payload.salvageValue,
      UsefulLifeMonths: payload.usefulLifeMonths,
      usefulLifeMonths: payload.usefulLifeMonths,
      DepreciationMethod: payload.depreciationMethod ?? null,
      depreciationMethod: payload.depreciationMethod ?? null,
      CustodianEmployeePublicId: payload.custodianEmployeePublicId ?? null,
      custodianEmployeePublicId: payload.custodianEmployeePublicId ?? null,
    };
  }

  private toUpdateBody(payload: FixedAssetUpdatePayload): Record<string, unknown> {
    return {
      ...this.toCreateBody(payload),
      RowVersion: payload.rowVersion ?? null,
      rowVersion: payload.rowVersion ?? null,
    };
  }
}
