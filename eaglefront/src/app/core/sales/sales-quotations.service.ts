import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedSalesQuotationResult,
  normalizeSalesQuotationDetail,
  normalizeSalesQuotationPrint,
  normalizeSalesQuotationsSummary,
} from './sales-quotation-dto-normalize';
import type {
  SalesQuotationDetailDto,
  SalesQuotationDraftPayload,
  SalesQuotationListItemDto,
  SalesQuotationPrintDto,
  SalesQuotationsListQuery,
  SalesQuotationsSummaryDto,
  SalesQuotationsSummaryQuery,
} from './sales-quotation.model';

@Injectable({ providedIn: 'root' })
export class SalesQuotationsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/quotations';

  listPaged(query: SalesQuotationsListQuery): Observable<PagedResult<SalesQuotationListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.displayStatus != null) params = params.set('DisplayStatus', String(query.displayStatus));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedSalesQuotationResult(raw)),
    );
  }

  getSummary(query?: SalesQuotationsSummaryQuery): Observable<SalesQuotationsSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        BranchPublicId: query.branchPublicId?.trim(),
        Status: query.status,
        DisplayStatus: query.displayStatus,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSalesQuotationsSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<SalesQuotationDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesQuotationDetail(raw)));
  }

  getForPrint(publicId: string, layout?: string | null): Observable<SalesQuotationPrintDto> {
    let params = new HttpParams();
    if (layout?.trim()) params = params.set('layout', layout.trim());
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/print`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesQuotationPrint(raw)));
  }

  createDraft(payload: SalesQuotationDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: SalesQuotationDraftPayload): Observable<void> {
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

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map(() => undefined));
  }

  convertToInvoice(
    publicId: string,
    lines: { quotationLinePublicId: string; qty: number }[],
  ): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(publicId)}/convert-to-invoice`, {
        Lines: lines.map((l) => ({
          QuotationLinePublicId: l.quotationLinePublicId,
          quotationLinePublicId: l.quotationLinePublicId,
          Qty: l.qty,
          qty: l.qty,
        })),
        lines,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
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

  private toBody(payload: SalesQuotationDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId ?? null,
      warehousePublicId: payload.warehousePublicId ?? null,
      CustomerPartnerPublicId: payload.customerPartnerPublicId,
      customerPartnerPublicId: payload.customerPartnerPublicId,
      CurrencyPublicId: payload.currencyPublicId,
      currencyPublicId: payload.currencyPublicId,
      PriceListPublicId: payload.priceListPublicId ?? null,
      priceListPublicId: payload.priceListPublicId ?? null,
      QuotationDate: payload.quotationDate,
      quotationDate: payload.quotationDate,
      ValidUntil: payload.validUntil ?? null,
      validUntil: payload.validUntil ?? null,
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
        UnitPrice: l.unitPrice,
        unitPrice: l.unitPrice,
        LineTotal: l.lineTotal,
        lineTotal: l.lineTotal,
        DiscountAmount: l.discountAmount,
        discountAmount: l.discountAmount,
        LineDiscountType: l.lineDiscountType ?? null,
        lineDiscountType: l.lineDiscountType ?? null,
        LineDiscountValue: l.lineDiscountValue,
        lineDiscountValue: l.lineDiscountValue,
        TaxAmount: l.taxAmount,
        taxAmount: l.taxAmount,
        NetLineTotal: l.netLineTotal,
        netLineTotal: l.netLineTotal,
        BarcodeSnapshot: l.barcodeSnapshot ?? null,
        barcodeSnapshot: l.barcodeSnapshot ?? null,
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
