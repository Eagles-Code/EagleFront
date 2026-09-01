import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  PostTransactionPayload,
  TransactionAttachmentDto,
  TransactionCreatePayload,
  TransactionDetailDto,
  TransactionListItemDto,
  TransactionUpdatePayload,
  TransactionsListQuery,
  TreasuryCashReconciliationItemDto,
  TreasuryCashInstrumentMovementItemDto,
  CashInstrumentTypeFilter,
} from '../models/transaction.model';
import {
  extractCreatedTransactionPublicId,
  normalizeCashReconciliationList,
  normalizeCashInstrumentMovementList,
  normalizePagedTransactionResult,
  normalizeTransactionAttachment,
  normalizeTransactionDetail,
} from './transaction-dto-normalize';

function toDraftBody(
  p: TransactionCreatePayload | TransactionUpdatePayload,
  includeBranch: boolean,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    TransactionType: p.transactionType,
    PaymentMethodType: p.paymentMethodType,
    TransactionDate: p.transactionDate,
    Amount: p.amount,
    ExchangeRate: p.exchangeRate ?? 1,
    SafePublicId: p.safePublicId?.trim() || null,
    BankAccountPublicId: p.bankAccountPublicId?.trim() || null,
    ElectronicWalletPublicId: p.electronicWalletPublicId?.trim() || null,
    PartnerPublicId: p.partnerPublicId?.trim() || null,
    PaymentReferenceNo: p.paymentReferenceNo?.trim() || null,
    Notes: p.notes?.trim() || null,
    TargetSafePublicId: p.targetSafePublicId?.trim() || null,
    TargetBankAccountPublicId: p.targetBankAccountPublicId?.trim() || null,
    TargetElectronicWalletPublicId: p.targetElectronicWalletPublicId?.trim() || null,
  };
  if (includeBranch && 'branchPublicId' in p) {
    body['BranchPublicId'] = p.branchPublicId;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class TransactionsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/transactions';

  listPaged(query: TransactionsListQuery): Observable<PagedResult<TransactionListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const branch = query.branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    if (query.transactionType != null) {
      params = params.set('TransactionType', String(query.transactionType));
    }
    if (query.paymentMethodType != null) {
      params = params.set('PaymentMethodType', String(query.paymentMethodType));
    }
    const search = query.search?.trim();
    if (search) {
      params = params.set('Search', search);
    }
    const fromUtc = query.fromUtc?.trim();
    if (fromUtc) {
      params = params.set('FromUtc', fromUtc);
    }
    const toUtc = query.toUtc?.trim();
    if (toUtc) {
      params = params.set('ToUtc', toUtc);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedTransactionResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<TransactionDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTransactionDetail(raw)));
  }

  create(body: TransactionCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toDraftBody(body, true)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedTransactionPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing transaction id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: TransactionUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toDraftBody(body, false))
      .pipe(map(unwrapVoidApiResponse));
  }

  post(publicId: string, body: PostTransactionPayload = {}): Observable<void> {
    const payload: Record<string, unknown> = {};
    if (body.counterpartAccountPublicId?.trim()) {
      payload['CounterpartAccountPublicId'] = body.counterpartAccountPublicId.trim();
    }
    if (body.adjustmentIncreasesCash != null) {
      payload['AdjustmentIncreasesCash'] = body.adjustmentIncreasesCash;
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, payload)
      .pipe(map(unwrapVoidApiResponse));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map(unwrapVoidApiResponse));
  }

  listAttachments(publicId: string): Observable<TransactionAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) =>
          Array.isArray(raw) ? raw.map((row) => normalizeTransactionAttachment(row)) : [],
        ),
      );
  }

  uploadAttachment(
    publicId: string,
    file: File,
    displayName?: string | null,
  ): Observable<TransactionAttachmentDto> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) {
      form.append('DisplayName', displayName.trim());
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`, form)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTransactionAttachment(raw)));
  }

  deleteAttachment(publicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map(unwrapVoidApiResponse));
  }

  attachmentDownloadPath(publicId: string, attachmentPublicId: string): string {
    return `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`;
  }

  getCashInstruments(
    branchPublicId?: string | null,
    asOfDate?: string | null,
    includeInactive = false,
  ): Observable<TreasuryCashReconciliationItemDto[]> {
    let params = new HttpParams().set('IncludeInactive', String(includeInactive));
    const branch = branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
    const asOf = asOfDate?.trim();
    if (asOf) {
      params = params.set('AsOfDate', asOf);
    }
    return this.http
      .get<ApiResponse<unknown>>('treasury/reconciliation/cash-instruments', { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeCashReconciliationList(raw)));
  }

  getCashInstrumentMovements(
    instrumentPublicId: string,
    type: CashInstrumentTypeFilter,
    from?: string | null,
    to?: string | null,
  ): Observable<TreasuryCashInstrumentMovementItemDto[]> {
    let params = new HttpParams().set('type', type);
    const fromVal = from?.trim();
    if (fromVal) {
      params = params.set('from', fromVal);
    }
    const toVal = to?.trim();
    if (toVal) {
      params = params.set('to', toVal);
    }
    return this.http
      .get<ApiResponse<unknown>>(
        `treasury/reconciliation/cash-instruments/${encodeURIComponent(instrumentPublicId)}/movements`,
        { params },
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeCashInstrumentMovementList(raw)));
  }
}
