import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  InvoicePaymentAlertDto,
  InvoicePaymentAttachmentDto,
  InvoicePaymentByInvoiceItemDto,
  InvoicePaymentSummaryDto,
  InvoicePaymentsListQuery,
  RecordInvoicePaymentPayload,
  RecordInvoicePaymentResultDto,
  InvoicePaymentListItemDto,
} from '../models/invoice-payment.model';
import {
  normalizeInvoicePaymentAlert,
  normalizeInvoicePaymentAttachment,
  normalizeInvoicePaymentByInvoiceItem,
  normalizeInvoicePaymentSummary,
  normalizePagedInvoicePaymentResult,
  normalizeRecordInvoicePaymentResult,
} from './invoice-payments-dto-normalize';

function splitBody(split: RecordInvoicePaymentPayload['splits'][number]): Record<string, unknown> {
  return {
    Amount: split.amount,
    PaymentMethod: split.paymentMethod,
    SafePublicId: split.safePublicId?.trim() || null,
    BankAccountPublicId: split.bankAccountPublicId?.trim() || null,
    ElectronicWalletPublicId: split.electronicWalletPublicId?.trim() || null,
    PaymentReferenceNo: split.paymentReferenceNo?.trim() || null,
  };
}

function listParams(query: InvoicePaymentsListQuery): HttpParams {
  let params = new HttpParams()
    .set('PageNumber', String(query.pageNumber))
    .set('PageSize', String(query.pageSize));
  const branch = query.branchPublicId?.trim();
  if (branch) params = params.set('BranchPublicId', branch);
  if (query.from) params = params.set('From', query.from);
  if (query.to) params = params.set('To', query.to);
  if (query.paymentMethod != null) params = params.set('PaymentMethod', String(query.paymentMethod));
  if (query.invoiceKind != null) params = params.set('InvoiceKind', String(query.invoiceKind));
  const search = query.search?.trim();
  if (search) params = params.set('Search', search);
  return params;
}

@Injectable({ providedIn: 'root' })
export class InvoicePaymentsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/invoice-payments';

  listPaged(query: InvoicePaymentsListQuery): Observable<PagedResult<InvoicePaymentListItemDto>> {
    return this.http.get<ApiResponse<unknown>>(this.base, { params: listParams(query) }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInvoicePaymentResult(raw)),
    );
  }

  summary(branchPublicId?: string | null, from?: string | null, to?: string | null): Observable<InvoicePaymentSummaryDto> {
    let params = new HttpParams();
    const branch = branchPublicId?.trim();
    if (branch) params = params.set('BranchPublicId', branch);
    if (from) params = params.set('From', from);
    if (to) params = params.set('To', to);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeInvoicePaymentSummary(raw)),
    );
  }

  alerts(branchPublicId?: string | null): Observable<InvoicePaymentAlertDto[]> {
    let params = new HttpParams();
    const branch = branchPublicId?.trim();
    if (branch) params = params.set('BranchPublicId', branch);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/alerts`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => ((raw as unknown[]) ?? []).map(normalizeInvoicePaymentAlert)),
    );
  }

  exportCsv(query: InvoicePaymentsListQuery): Observable<Blob> {
    return this.http.get(`${this.base}/export`, {
      params: listParams(query),
      responseType: 'blob',
    });
  }

  byInvoice(invoicePublicId: string): Observable<InvoicePaymentByInvoiceItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/by-invoice/${invoicePublicId}`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => ((raw as unknown[]) ?? []).map(normalizeInvoicePaymentByInvoiceItem)),
      );
  }

  recordSales(invoicePublicId: string, payload: RecordInvoicePaymentPayload): Observable<RecordInvoicePaymentResultDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/sales`, {
        SalesInvoicePublicId: invoicePublicId,
        Splits: payload.splits.map(splitBody),
        PaymentDate: payload.paymentDate ?? null,
        Notes: payload.notes?.trim() || null,
        IdempotencyKey: payload.idempotencyKey?.trim() || null,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeRecordInvoicePaymentResult(raw)));
  }

  recordPurchase(
    invoicePublicId: string,
    payload: RecordInvoicePaymentPayload,
  ): Observable<RecordInvoicePaymentResultDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/purchases`, {
        PurchaseInvoicePublicId: invoicePublicId,
        Splits: payload.splits.map(splitBody),
        PaymentDate: payload.paymentDate ?? null,
        Notes: payload.notes?.trim() || null,
        IdempotencyKey: payload.idempotencyKey?.trim() || null,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeRecordInvoicePaymentResult(raw)));
  }

  listAttachments(journalEntryPublicId: string): Observable<InvoicePaymentAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/batches/${journalEntryPublicId}/attachments`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => ((raw as unknown[]) ?? []).map(normalizeInvoicePaymentAttachment)),
      );
  }

  uploadAttachment(
    journalEntryPublicId: string,
    file: File,
    displayName?: string | null,
  ): Observable<InvoicePaymentAttachmentDto> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) form.append('DisplayName', displayName.trim());
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/batches/${journalEntryPublicId}/attachments`, form)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeInvoicePaymentAttachment(raw)));
  }

  downloadAttachment(journalEntryPublicId: string, attachmentPublicId: string): Observable<Blob> {
    return this.http.get(`${this.base}/batches/${journalEntryPublicId}/attachments/${attachmentPublicId}`, {
      responseType: 'blob',
    });
  }

  deleteAttachment(journalEntryPublicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/batches/${journalEntryPublicId}/attachments/${attachmentPublicId}`)
      .pipe(map(() => undefined));
  }
}
