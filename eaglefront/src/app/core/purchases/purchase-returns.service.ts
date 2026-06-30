import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizePagedPurchaseReturnResult,
  normalizePurchaseReturnDetail,
  normalizePurchaseReturnPostPreview,
  normalizePurchaseReturnPrint,
  normalizePurchaseReturnsSummary,
} from './purchase-return-dto-normalize';
import type {
  PostPurchaseReturnPayload,
  PurchaseReturnDetailDto,
  PurchaseReturnDraftPayload,
  PurchaseReturnListItemDto,
  PurchaseReturnPostPreviewDto,
  PurchaseReturnPrintDto,
  PurchaseReturnsListQuery,
  PurchaseReturnsSummaryDto,
} from './purchase-return.model';

@Injectable({ providedIn: 'root' })
export class PurchaseReturnsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/returns';

  listPaged(query: PurchaseReturnsListQuery): Observable<PagedResult<PurchaseReturnListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.supplierPartnerPublicId?.trim()) {
      params = params.set('SupplierPartnerPublicId', query.supplierPartnerPublicId.trim());
    }
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPurchaseReturnResult(raw)),
    );
  }

  getSummary(query?: {
    branchPublicId?: string;
    supplierPartnerPublicId?: string;
    fromUtc?: string;
    toUtc?: string;
  }): Observable<PurchaseReturnsSummaryDto> {
    let params = new HttpParams();
    if (query?.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query?.supplierPartnerPublicId?.trim()) {
      params = params.set('SupplierPartnerPublicId', query.supplierPartnerPublicId.trim());
    }
    if (query?.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query?.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePurchaseReturnsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<PurchaseReturnDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseReturnDetail(raw)));
  }

  getPrint(publicId: string, layout?: string | null): Observable<PurchaseReturnPrintDto> {
    let params = new HttpParams();
    if (layout?.trim()) params = params.set('layout', layout.trim());
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/print`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseReturnPrint(raw)));
  }

  getPostPreview(
    publicId: string,
    options?: {
      refundSafePublicId?: string | null;
      refundPaymentMethod?: number | null;
      refundBankAccountPublicId?: string | null;
      refundPaymentInstrumentNo?: string | null;
    },
  ): Observable<PurchaseReturnPostPreviewDto> {
    let params = new HttpParams();
    if (options?.refundSafePublicId?.trim()) {
      params = params.set('refundSafePublicId', options.refundSafePublicId.trim());
    }
    if (options?.refundPaymentMethod != null) {
      params = params.set('refundPaymentMethod', String(options.refundPaymentMethod));
    }
    if (options?.refundBankAccountPublicId?.trim()) {
      params = params.set('refundBankAccountPublicId', options.refundBankAccountPublicId.trim());
    }
    if (options?.refundPaymentInstrumentNo?.trim()) {
      params = params.set('refundPaymentInstrumentNo', options.refundPaymentInstrumentNo.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post-preview`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseReturnPostPreview(raw)));
  }

  createDraft(payload: PurchaseReturnDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: PurchaseReturnDraftPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        publicId,
        ...this.toBody(payload),
      })
      .pipe(
        map((res) => {
          unwrapApiResponse(res);
          return undefined;
        }),
      );
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(
        map((res) => {
          unwrapApiResponse(res);
          return undefined;
        }),
      );
  }

  post(publicId: string, payload?: PostPurchaseReturnPayload): Observable<void> {
    const body: Record<string, unknown> = {};
    if (payload?.refundSafePublicId?.trim()) {
      body['RefundSafePublicId'] = payload.refundSafePublicId.trim();
      body['refundSafePublicId'] = payload.refundSafePublicId.trim();
    }
    if (payload?.refundPaymentMethod != null) {
      body['RefundPaymentMethod'] = payload.refundPaymentMethod;
      body['refundPaymentMethod'] = payload.refundPaymentMethod;
    }
    if (payload?.refundBankAccountPublicId?.trim()) {
      body['RefundBankAccountPublicId'] = payload.refundBankAccountPublicId.trim();
      body['refundBankAccountPublicId'] = payload.refundBankAccountPublicId.trim();
    }
    if (payload?.refundPaymentInstrumentNo?.trim()) {
      body['RefundPaymentInstrumentNo'] = payload.refundPaymentInstrumentNo.trim();
      body['refundPaymentInstrumentNo'] = payload.refundPaymentInstrumentNo.trim();
    }
    if (payload?.idempotencyKey?.trim()) {
      body['IdempotencyKey'] = payload.idempotencyKey.trim();
      body['idempotencyKey'] = payload.idempotencyKey.trim();
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, body)
      .pipe(
        map((res) => {
          unwrapApiResponse(res);
          return undefined;
        }),
      );
  }

  private toBody(payload: PurchaseReturnDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      SupplierPartnerPublicId: payload.supplierPartnerPublicId,
      supplierPartnerPublicId: payload.supplierPartnerPublicId,
      OriginalPurchaseInvoicePublicId: payload.originalPurchaseInvoicePublicId,
      originalPurchaseInvoicePublicId: payload.originalPurchaseInvoicePublicId,
      SettlementTerms: payload.settlementTerms,
      settlementTerms: payload.settlementTerms,
      ReturnDate: payload.returnDate,
      returnDate: payload.returnDate,
      ReasonAr: payload.reasonAr ?? null,
      reasonAr: payload.reasonAr ?? null,
      ReasonEn: payload.reasonEn ?? null,
      reasonEn: payload.reasonEn ?? null,
      SubTotal: payload.subTotal,
      subTotal: payload.subTotal,
      DiscountAmount: payload.discountAmount,
      discountAmount: payload.discountAmount,
      TaxAmount: payload.taxAmount,
      taxAmount: payload.taxAmount,
      NetTotal: payload.netTotal,
      netTotal: payload.netTotal,
      RefundAmount: payload.refundAmount,
      refundAmount: payload.refundAmount,
      CostCenterPublicId: payload.costCenterPublicId ?? null,
      costCenterPublicId: payload.costCenterPublicId ?? null,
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
        DiscountAmount: l.discountAmount,
        discountAmount: l.discountAmount,
        TaxAmount: l.taxAmount,
        taxAmount: l.taxAmount,
        NetLineTotal: l.netLineTotal,
        netLineTotal: l.netLineTotal,
        OriginalPurchaseInvoiceItemPublicId: l.originalPurchaseInvoiceItemPublicId ?? null,
        originalPurchaseInvoiceItemPublicId: l.originalPurchaseInvoiceItemPublicId ?? null,
        BatchPublicId: l.batchPublicId ?? null,
        batchPublicId: l.batchPublicId ?? null,
      })),
      lines: payload.lines.map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId ?? null,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitCost: l.unitCost,
        discountAmount: l.discountAmount,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
        originalPurchaseInvoiceItemPublicId: l.originalPurchaseInvoiceItemPublicId ?? null,
        batchPublicId: l.batchPublicId ?? null,
      })),
    };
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

  attachmentDownloadPath(publicId: string, attachmentPublicId: string): string {
    return `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`;
  }
}
