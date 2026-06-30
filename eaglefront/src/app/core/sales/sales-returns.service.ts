import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizePagedSalesReturnResult,
  normalizeSalesReturnDetail,
  normalizeSalesReturnPostPreview,
  normalizeSalesReturnPrint,
  normalizeSalesReturnsSummary,
} from './sales-return-dto-normalize';
import type {
  PostSalesReturnPayload,
  SalesReturnDetailDto,
  SalesReturnDraftPayload,
  SalesReturnListItemDto,
  SalesReturnPostPreviewDto,
  SalesReturnPrintDto,
  SalesReturnsListQuery,
  SalesReturnsSummaryDto,
} from './sales-return.model';

@Injectable({ providedIn: 'root' })
export class SalesReturnsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/returns';

  listPaged(query: SalesReturnsListQuery): Observable<PagedResult<SalesReturnListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.customerPartnerPublicId?.trim()) {
      params = params.set('CustomerPartnerPublicId', query.customerPartnerPublicId.trim());
    }
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedSalesReturnResult(raw)),
    );
  }

  getSummary(query?: {
    branchPublicId?: string;
    customerPartnerPublicId?: string;
    fromUtc?: string;
    toUtc?: string;
  }): Observable<SalesReturnsSummaryDto> {
    let params = new HttpParams();
    if (query?.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query?.customerPartnerPublicId?.trim()) {
      params = params.set('CustomerPartnerPublicId', query.customerPartnerPublicId.trim());
    }
    if (query?.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query?.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSalesReturnsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<SalesReturnDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesReturnDetail(raw)));
  }

  getPrint(publicId: string, layout?: string | null): Observable<SalesReturnPrintDto> {
    let params = new HttpParams();
    if (layout?.trim()) params = params.set('layout', layout.trim());
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/print`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesReturnPrint(raw)));
  }

  getPostPreview(
    publicId: string,
    refundSafePublicId?: string | null,
  ): Observable<SalesReturnPostPreviewDto> {
    let params = new HttpParams();
    if (refundSafePublicId?.trim()) {
      params = params.set('refundSafePublicId', refundSafePublicId.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post-preview`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesReturnPostPreview(raw)));
  }

  createDraft(payload: SalesReturnDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: SalesReturnDraftPayload): Observable<void> {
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

  post(publicId: string, payload?: PostSalesReturnPayload): Observable<void> {
    const body: Record<string, unknown> = {};
    if (payload?.refundSplits?.length) {
      body['RefundSplits'] = payload.refundSplits.map((s) => ({
        PaymentMethod: s.paymentMethod,
        paymentMethod: s.paymentMethod,
        Amount: s.amount,
        amount: s.amount,
        SafePublicId: s.safePublicId ?? null,
        safePublicId: s.safePublicId ?? null,
        BankAccountPublicId: s.bankAccountPublicId ?? null,
        bankAccountPublicId: s.bankAccountPublicId ?? null,
        ElectronicWalletPublicId: s.electronicWalletPublicId ?? null,
        electronicWalletPublicId: s.electronicWalletPublicId ?? null,
        PaymentReferenceNo: s.paymentReferenceNo ?? null,
        paymentReferenceNo: s.paymentReferenceNo ?? null,
      }));
      body['refundSplits'] = body['RefundSplits'];
    }
    if (payload?.refundSafePublicId?.trim()) {
      body['RefundSafePublicId'] = payload.refundSafePublicId.trim();
      body['refundSafePublicId'] = payload.refundSafePublicId.trim();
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

  private toBody(payload: SalesReturnDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      CustomerPartnerPublicId: payload.customerPartnerPublicId,
      customerPartnerPublicId: payload.customerPartnerPublicId,
      OriginalSalesInvoicePublicId: payload.originalSalesInvoicePublicId,
      originalSalesInvoicePublicId: payload.originalSalesInvoicePublicId,
      CostCenterPublicId: payload.costCenterPublicId ?? null,
      costCenterPublicId: payload.costCenterPublicId ?? null,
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
        UnitPrice: l.unitPrice,
        unitPrice: l.unitPrice,
        DiscountAmount: l.discountAmount,
        discountAmount: l.discountAmount,
        TaxAmount: l.taxAmount,
        taxAmount: l.taxAmount,
        NetLineTotal: l.netLineTotal,
        netLineTotal: l.netLineTotal,
        OriginalSalesInvoiceItemPublicId: l.originalSalesInvoiceItemPublicId ?? null,
        originalSalesInvoiceItemPublicId: l.originalSalesInvoiceItemPublicId ?? null,
        BatchPublicId: l.batchPublicId ?? null,
        batchPublicId: l.batchPublicId ?? null,
      })),
      lines: payload.lines.map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId ?? null,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitPrice: l.unitPrice,
        discountAmount: l.discountAmount,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
        originalSalesInvoiceItemPublicId: l.originalSalesInvoiceItemPublicId ?? null,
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
