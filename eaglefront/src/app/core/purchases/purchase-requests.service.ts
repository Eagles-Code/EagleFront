import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedPurchaseRequestResult,
  normalizePurchaseRequestDetail,
  normalizePurchaseRequestsSummary,
} from './purchase-request-dto-normalize';
import type {
  PurchaseRequestDetailDto,
  PurchaseRequestDraftPayload,
  PurchaseRequestListItemDto,
  PurchaseRequestsListQuery,
  PurchaseRequestsSummaryDto,
  PurchaseRequestsSummaryQuery,
} from './purchase-request.model';

@Injectable({ providedIn: 'root' })
export class PurchaseRequestsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/requests';

  listPaged(query: PurchaseRequestsListQuery): Observable<PagedResult<PurchaseRequestListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.approvalStatus != null) params = params.set('ApprovalStatus', String(query.approvalStatus));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    if (query.eligibleForOrder != null) {
      params = params.set('EligibleForOrder', String(query.eligibleForOrder));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPurchaseRequestResult(raw)),
    );
  }

  getSummary(query?: PurchaseRequestsSummaryQuery): Observable<PurchaseRequestsSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        BranchPublicId: query.branchPublicId?.trim(),
        Status: query.status,
        ApprovalStatus: query.approvalStatus,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePurchaseRequestsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<PurchaseRequestDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseRequestDetail(raw)));
  }

  createDraft(payload: PurchaseRequestDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: PurchaseRequestDraftPayload): Observable<void> {
    return this.http
      .put<unknown>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        publicId,
        ...this.toBody(payload),
      })
      .pipe(map(() => undefined));
  }

  submit(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/submit`, {})
      .pipe(map(() => undefined));
  }

  review(publicId: string, approve: boolean, reviewNotes?: string | null): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/review`, {
        Approve: approve,
        approve,
        ReviewNotes: reviewNotes ?? null,
        reviewNotes: reviewNotes ?? null,
      })
      .pipe(map(() => undefined));
  }

  convertToOrder(publicId: string, supplierPartnerPublicId?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(publicId)}/convert-to-order`, {
        SupplierPartnerPublicId: supplierPartnerPublicId ?? null,
        supplierPartnerPublicId: supplierPartnerPublicId ?? null,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map(() => undefined));
  }

  uploadAttachment(publicId: string, file: File, displayName?: string | null): Observable<void> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) form.append('DisplayName', displayName.trim());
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

  private toBody(payload: PurchaseRequestDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      SupplierPartnerPublicId: payload.supplierPartnerPublicId ?? null,
      supplierPartnerPublicId: payload.supplierPartnerPublicId ?? null,
      CostCenterPublicId: payload.costCenterPublicId ?? null,
      costCenterPublicId: payload.costCenterPublicId ?? null,
      CurrencyPublicId: payload.currencyPublicId,
      currencyPublicId: payload.currencyPublicId,
      RequestDate: payload.requestDate,
      requestDate: payload.requestDate,
      RequiredDate: payload.requiredDate ?? null,
      requiredDate: payload.requiredDate ?? null,
      NotesAr: payload.notesAr ?? null,
      notesAr: payload.notesAr ?? null,
      NotesEn: payload.notesEn ?? null,
      notesEn: payload.notesEn ?? null,
      ExchangeRate: payload.exchangeRate,
      exchangeRate: payload.exchangeRate,
      SubTotal: payload.subTotal,
      subTotal: payload.subTotal,
      DiscountType: payload.discountType ?? null,
      discountType: payload.discountType ?? null,
      DiscountValue: payload.discountValue,
      discountValue: payload.discountValue,
      DiscountAmount: payload.discountAmount,
      discountAmount: payload.discountAmount,
      TaxAmount: payload.taxAmount,
      taxAmount: payload.taxAmount,
      ExtraAmount: payload.extraAmount,
      extraAmount: payload.extraAmount,
      NetTotal: payload.netTotal,
      netTotal: payload.netTotal,
      RowVersion: payload.rowVersion ?? null,
      rowVersion: payload.rowVersion ?? null,
      Lines: payload.lines.map((l) => ({
        ProductPublicId: l.productPublicId,
        productPublicId: l.productPublicId,
        ProductVariantPublicId: l.productVariantPublicId ?? null,
        productVariantPublicId: l.productVariantPublicId ?? null,
        UnitPublicId: l.unitPublicId,
        unitPublicId: l.unitPublicId,
        Qty: l.qty,
        qty: l.qty,
        UnitCost: l.unitCost,
        unitCost: l.unitCost,
        LineTotal: l.lineTotal,
        lineTotal: l.lineTotal,
        DiscountAmount: l.discountAmount,
        discountAmount: l.discountAmount,
        TaxAmount: l.taxAmount,
        taxAmount: l.taxAmount,
        NetLineTotal: l.netLineTotal,
        netLineTotal: l.netLineTotal,
        Taxes: l.taxes?.map((t) => ({
          TaxRatePublicId: t.taxRatePublicId,
          taxRatePublicId: t.taxRatePublicId,
          TaxRateSnapshot: t.taxRateSnapshot,
          taxRateSnapshot: t.taxRateSnapshot,
          TaxAmount: t.taxAmount,
          taxAmount: t.taxAmount,
        })),
        taxes: l.taxes,
      })),
      lines: payload.lines,
    };
  }
}
