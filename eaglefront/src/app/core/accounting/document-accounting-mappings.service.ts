import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  DocumentAccountingMappingCreatePayload,
  DocumentAccountingMappingDetailDto,
  DocumentAccountingMappingDocumentTypeDto,
  DocumentAccountingMappingListItemDto,
  DocumentAccountingMappingUpdatePayload,
  DocumentAccountingMappingsListQuery,
} from '../models/document-accounting-mapping.model';
import {
  extractCreatedDocumentAccountingMappingPublicId,
  normalizeDocumentAccountingMappingDetail,
  normalizeDocumentAccountingMappingDocumentType,
  normalizePagedDocumentAccountingMappingResult,
} from './document-accounting-mapping-dto-normalize';

function toAccountBody(p: DocumentAccountingMappingCreatePayload): Record<string, unknown> {
  return {
    DocumentType: p.documentType,
    BranchPublicId: p.branchPublicId?.trim() || null,
    Priority: p.priority,
    RevenueAccountPublicId: p.revenueAccountPublicId?.trim() || null,
    ExpenseAccountPublicId: p.expenseAccountPublicId?.trim() || null,
    InventoryAccountPublicId: p.inventoryAccountPublicId?.trim() || null,
    TaxAccountPublicId: p.taxAccountPublicId?.trim() || null,
    DiscountAccountPublicId: p.discountAccountPublicId?.trim() || null,
    ReceivableAccountPublicId: p.receivableAccountPublicId?.trim() || null,
    PayableAccountPublicId: p.payableAccountPublicId?.trim() || null,
    COGSAccountPublicId: p.cogsAccountPublicId?.trim() || null,
    AssetAccountPublicId: p.assetAccountPublicId?.trim() || null,
    AccumulatedDepreciationAccountPublicId: p.accumulatedDepreciationAccountPublicId?.trim() || null,
    DepreciationExpenseAccountPublicId: p.depreciationExpenseAccountPublicId?.trim() || null,
  };
}

function toUpdateBody(p: DocumentAccountingMappingUpdatePayload): Record<string, unknown> {
  return {
    ...toAccountBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class DocumentAccountingMappingsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/document-mappings';

  listPaged(
    query: DocumentAccountingMappingsListQuery,
  ): Observable<PagedResult<DocumentAccountingMappingListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const docType = query.documentType?.trim();
    if (docType) {
      params = params.set('DocumentType', docType);
    }
    const branch = query.branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedDocumentAccountingMappingResult(raw)),
    );
  }

  listDocumentTypes(): Observable<DocumentAccountingMappingDocumentTypeDto[]> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/document-types`).pipe(
      map(unwrapApiResponse),
      map((raw) =>
        Array.isArray(raw) ? raw.map((row) => normalizeDocumentAccountingMappingDocumentType(row)) : [],
      ),
    );
  }

  getByPublicId(publicId: string): Observable<DocumentAccountingMappingDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeDocumentAccountingMappingDetail(raw)));
  }

  create(body: DocumentAccountingMappingCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toAccountBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedDocumentAccountingMappingPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing document mapping id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: DocumentAccountingMappingUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
