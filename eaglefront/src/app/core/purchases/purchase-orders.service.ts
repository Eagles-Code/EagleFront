import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedPurchaseOrderResult,
  normalizePurchaseOrderDetail,
  normalizePurchaseOrdersSummary,
} from './purchase-order-dto-normalize';
import type {
  PurchaseOrderDetailDto,
  PurchaseOrderDraftPayload,
  PurchaseOrderListItemDto,
  PurchaseOrdersListQuery,
  PurchaseOrdersSummaryDto,
  PurchaseOrdersSummaryQuery,
} from './purchase-order.model';

@Injectable({ providedIn: 'root' })
export class PurchaseOrdersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/orders';

  listPaged(query: PurchaseOrdersListQuery): Observable<PagedResult<PurchaseOrderListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    if (query.availableForInvoiceLink) params = params.set('AvailableForInvoiceLink', 'true');
    if (query.forInvoicePublicId?.trim()) {
      params = params.set('ForInvoicePublicId', query.forInvoicePublicId.trim());
    }
    if (query.availableForGoodsReceipt) params = params.set('AvailableForGoodsReceipt', 'true');
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPurchaseOrderResult(raw)),
    );
  }

  getSummary(query?: PurchaseOrdersSummaryQuery): Observable<PurchaseOrdersSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        BranchPublicId: query.branchPublicId?.trim(),
        Status: query.status,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePurchaseOrdersSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<PurchaseOrderDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseOrderDetail(raw)));
  }

  createDraft(payload: PurchaseOrderDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: PurchaseOrderDraftPayload): Observable<void> {
    return this.http
      .put<unknown>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        publicId,
        ...this.toBody(payload),
      })
      .pipe(map(() => undefined));
  }

  post(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/post`, {})
      .pipe(map(() => undefined));
  }

  startDelivery(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/start-delivery`, {})
      .pipe(map(() => undefined));
  }

  complete(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/complete`, {})
      .pipe(map(() => undefined));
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

  private toBody(payload: PurchaseOrderDraftPayload): Record<string, unknown> {
    return {
      PurchaseRequestPublicId: payload.purchaseRequestPublicId ?? null,
      purchaseRequestPublicId: payload.purchaseRequestPublicId ?? null,
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      SupplierPartnerPublicId: payload.supplierPartnerPublicId,
      supplierPartnerPublicId: payload.supplierPartnerPublicId,
      CurrencyPublicId: payload.currencyPublicId,
      currencyPublicId: payload.currencyPublicId,
      OrderDate: payload.orderDate,
      orderDate: payload.orderDate,
      ExpectedDeliveryDate: payload.expectedDeliveryDate ?? null,
      expectedDeliveryDate: payload.expectedDeliveryDate ?? null,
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
