import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ExpenseAttachmentDto,
  ExpenseCreatePayload,
  ExpenseDetailDto,
  ExpenseDraftPaymentPayload,
  ExpenseListItemDto,
  ExpenseUpdatePayload,
  ExpensesListQuery,
  PostExpensePayload,
} from '../models/expense.model';
import {
  extractCreatedExpensePublicId,
  normalizeExpenseAttachment,
  normalizeExpenseDetail,
  normalizePagedExpenseResult,
} from './expense-dto-normalize';

function draftPaymentBody(p: ExpenseDraftPaymentPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (p.paymentMethod != null) {
    body['PaymentMethod'] = p.paymentMethod;
  }
  if (p.paymentDate?.trim()) {
    body['PaymentDate'] = p.paymentDate.trim();
  }
  if (p.safePublicId?.trim()) {
    body['SafePublicId'] = p.safePublicId.trim();
  }
  if (p.bankAccountPublicId?.trim()) {
    body['BankAccountPublicId'] = p.bankAccountPublicId.trim();
  }
  if (p.electronicWalletPublicId?.trim()) {
    body['ElectronicWalletPublicId'] = p.electronicWalletPublicId.trim();
  }
  if (p.paymentReferenceNo?.trim()) {
    body['PaymentReferenceNo'] = p.paymentReferenceNo.trim();
  }
  return body;
}

function toCreateBody(p: ExpenseCreatePayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    ExpenseCategoryPublicId: p.expenseCategoryPublicId,
    CurrencyPublicId: p.currencyPublicId,
    Amount: p.amount,
    ExchangeRate: p.exchangeRate ?? 1,
    Description: p.description ?? null,
    CostCenterPublicId: p.costCenterPublicId ?? null,
    costCenterPublicId: p.costCenterPublicId ?? null,
    ...draftPaymentBody(p),
  };
}

function toUpdateBody(p: ExpenseUpdatePayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    ExpenseCategoryPublicId: p.expenseCategoryPublicId,
    CurrencyPublicId: p.currencyPublicId,
    Amount: p.amount,
    ExchangeRate: p.exchangeRate ?? 1,
    Description: p.description ?? null,
    CostCenterPublicId: p.costCenterPublicId ?? null,
    costCenterPublicId: p.costCenterPublicId ?? null,
    ...draftPaymentBody(p),
  };
}

function toPostBody(p: PostExpensePayload): Record<string, unknown> {
  return {
    PaymentDate: p.paymentDate,
    PaymentMethod: p.paymentMethod,
    SafePublicId: p.safePublicId ?? null,
    BankAccountPublicId: p.bankAccountPublicId ?? null,
    ElectronicWalletPublicId: p.electronicWalletPublicId ?? null,
    PaymentReferenceNo: p.paymentReferenceNo ?? null,
  };
}

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/expenses';

  listPaged(query: ExpensesListQuery): Observable<PagedResult<ExpenseListItemDto>> {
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
      map((raw) => normalizePagedExpenseResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ExpenseDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeExpenseDetail(raw)));
  }

  create(body: ExpenseCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedExpensePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing expense id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ExpenseUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  post(publicId: string, body: PostExpensePayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, toPostBody(body))
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  listAttachments(publicId: string): Observable<ExpenseAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) =>
          Array.isArray(raw) ? raw.map((row) => normalizeExpenseAttachment(row)) : [],
        ),
      );
  }

  uploadAttachment(publicId: string, file: File, displayName?: string | null): Observable<ExpenseAttachmentDto> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) {
      form.append('DisplayName', displayName.trim());
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`, form)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeExpenseAttachment(raw)));
  }

  deleteAttachment(publicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  attachmentDownloadUrl(publicId: string, attachmentPublicId: string): string {
    return `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`;
  }
}
