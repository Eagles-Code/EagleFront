import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, toArray } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedSalesInvoiceResult,
  normalizeSalesInvoiceDetail,
  normalizeSalesInvoicePrint,
  normalizeSalesInvoicesSummary,
} from './sales-invoice-dto-normalize';
import type {
  PostSalesInvoicePayload,
  SalesInvoiceDetailDto,
  SalesInvoiceDraftPayload,
  SalesInvoiceListItemDto,
  SalesInvoiceNavigationDto,
  SalesInvoiceNavigationQuery,
  SalesInvoicePrintDto,
  SalesInvoicesListQuery,
  SalesInvoicesSummaryDto,
  SalesInvoicesSummaryQuery,
} from './sales-invoice.model';

@Injectable({ providedIn: 'root' })
export class SalesInvoicesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/invoices';

  listPaged(query: SalesInvoicesListQuery): Observable<PagedResult<SalesInvoiceListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId?.trim()) params = params.set('BranchPublicId', query.branchPublicId.trim());
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.paymentStatus != null) params = params.set('PaymentStatus', String(query.paymentStatus));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedSalesInvoiceResult(raw)),
    );
  }

  getSummary(query?: SalesInvoicesSummaryQuery): Observable<SalesInvoicesSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        BranchPublicId: query.branchPublicId?.trim(),
        Status: query.status,
        PaymentStatus: query.paymentStatus,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSalesInvoicesSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<SalesInvoiceDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesInvoiceDetail(raw)));
  }

  getNavigation(
    publicId: string,
    query: SalesInvoiceNavigationQuery = {},
  ): Observable<SalesInvoiceNavigationDto> {
    let params = new HttpParams();
    if (query.branchPublicId?.trim()) {
      params = params.set('BranchPublicId', query.branchPublicId.trim());
    }
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.paymentStatus != null) params = params.set('PaymentStatus', String(query.paymentStatus));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/navigation`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const o = (raw ?? {}) as Record<string, unknown>;
          const prev = o['previousPublicId'] ?? o['PreviousPublicId'];
          const next = o['nextPublicId'] ?? o['NextPublicId'];
          return {
            previousPublicId: typeof prev === 'string' && prev.trim() ? prev.trim() : null,
            nextPublicId: typeof next === 'string' && next.trim() ? next.trim() : null,
          };
        }),
      );
  }

  /** Post draft invoices one-by-one; continues after individual failures. */
  postDraftsSequential(
    publicIds: string[],
  ): Observable<{ succeeded: string[]; failed: { publicId: string; error: unknown }[] }> {
    if (!publicIds.length) {
      return of({ succeeded: [], failed: [] });
    }
    return from(publicIds).pipe(
      concatMap((publicId) =>
        this.post(publicId, { idempotencyKey: crypto.randomUUID() }).pipe(
          map(() => ({ ok: true as const, publicId })),
          catchError((error) => of({ ok: false as const, publicId, error })),
        ),
      ),
      toArray(),
      map((results) => ({
        succeeded: results.filter((r) => r.ok).map((r) => r.publicId),
        failed: results
          .filter((r): r is { ok: false; publicId: string; error: unknown } => !r.ok)
          .map((r) => ({ publicId: r.publicId, error: r.error })),
      })),
    );
  }

  listAllMatching(query: Omit<SalesInvoicesListQuery, 'pageNumber' | 'pageSize'>): Observable<SalesInvoiceListItemDto[]> {
    const pageSize = 100;
    const fetchPage = (pageNumber: number): Observable<PagedResult<SalesInvoiceListItemDto>> =>
      this.listPaged({ ...query, pageNumber, pageSize });
    return fetchPage(1).pipe(
      concatMap((first) => {
        const totalPages = Math.max(1, Math.ceil((first.totalCount ?? 0) / pageSize));
        if (totalPages <= 1) {
          return of(first.items ?? []);
        }
        return from(Array.from({ length: totalPages - 1 }, (_, i) => i + 2)).pipe(
          concatMap((pageNumber) => fetchPage(pageNumber).pipe(map((res) => res.items ?? []))),
          toArray(),
          map((restPages) => [...(first.items ?? []), ...restPages.flat()]),
        );
      }),
    );
  }

  getPrint(publicId: string, layout?: string | null): Observable<SalesInvoicePrintDto> {
    let params = new HttpParams();
    if (layout?.trim()) params = params.set('layout', layout.trim());
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/print`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesInvoicePrint(raw)));
  }

  /** @deprecated Use getPrint */
  getForPrint(publicId: string, layout?: string | null): Observable<SalesInvoicePrintDto> {
    return this.getPrint(publicId, layout);
  }

  createDraft(payload: SalesInvoiceDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: SalesInvoiceDraftPayload): Observable<void> {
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

  post(publicId: string, payload?: PostSalesInvoicePayload): Observable<void> {
    const body: Record<string, unknown> = {};
    if (payload?.paymentSplits?.length) {
      body['PaymentSplits'] = payload.paymentSplits.map((s) => ({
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
      body['paymentSplits'] = body['PaymentSplits'];
    }
    if (payload?.idempotencyKey?.trim()) {
      body['IdempotencyKey'] = payload.idempotencyKey.trim();
      body['idempotencyKey'] = payload.idempotencyKey.trim();
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, body)
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  private toBody(payload: SalesInvoiceDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      CustomerPartnerPublicId: payload.customerPartnerPublicId,
      customerPartnerPublicId: payload.customerPartnerPublicId,
      CurrencyPublicId: payload.currencyPublicId,
      currencyPublicId: payload.currencyPublicId,
      CostCenterPublicId: payload.costCenterPublicId ?? null,
      costCenterPublicId: payload.costCenterPublicId ?? null,
      InvoiceDate: payload.invoiceDate,
      invoiceDate: payload.invoiceDate,
      DueDate: payload.dueDate ?? null,
      dueDate: payload.dueDate ?? null,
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
      PaidAmount: payload.paidAmount,
      paidAmount: payload.paidAmount,
      IsDelivery: payload.isDelivery ?? false,
      isDelivery: payload.isDelivery ?? false,
      DeliveryDriverEmployeePublicId: payload.deliveryDriverEmployeePublicId ?? null,
      deliveryDriverEmployeePublicId: payload.deliveryDriverEmployeePublicId ?? null,
      SalesPersonUserPublicId: payload.salesPersonUserPublicId ?? null,
      salesPersonUserPublicId: payload.salesPersonUserPublicId ?? null,
      RowVersion: payload.rowVersion ?? null,
      rowVersion: payload.rowVersion ?? null,
      Lines: payload.lines.map((l) => this.lineBody(l)),
      lines: payload.lines.map((l) => this.lineBody(l)),
    };
  }

  private lineBody(l: SalesInvoiceDraftPayload['lines'][number]): Record<string, unknown> {
    return {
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
      TaxAmount: l.taxAmount,
      taxAmount: l.taxAmount,
      NetLineTotal: l.netLineTotal,
      netLineTotal: l.netLineTotal,
      BarcodeSnapshot: l.barcodeSnapshot ?? null,
      barcodeSnapshot: l.barcodeSnapshot ?? null,
      BatchPublicId: l.batchPublicId ?? null,
      batchPublicId: l.batchPublicId ?? null,
      LineDiscountType: l.lineDiscountType ?? null,
      lineDiscountType: l.lineDiscountType ?? null,
      LineDiscountValue: l.lineDiscountValue ?? 0,
      lineDiscountValue: l.lineDiscountValue ?? 0,
      Taxes: l.taxes?.map((t) => ({
        TaxRatePublicId: t.taxRatePublicId,
        taxRatePublicId: t.taxRatePublicId,
        TaxRateSnapshot: t.taxRateSnapshot,
        taxRateSnapshot: t.taxRateSnapshot,
        TaxAmount: t.taxAmount,
        taxAmount: t.taxAmount,
      })),
      taxes: l.taxes,
      SerialNumbers: l.serialNumbers ?? null,
      serialNumbers: l.serialNumbers ?? null,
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
