import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  RfqStatus,
  type RfqDetailDto,
  type RfqItemDto,
  type RfqListItemDto,
  type RfqsListQuery,
  type RfqStatusValue,
  type RfqSupplierDto,
  type SupplierQuotationDto,
  type SupplierQuotationLineDto,
} from './rfq.model';

const RFQ_STATUS: Record<string, RfqStatusValue> = {
  Draft: RfqStatus.Draft,
  Sent: RfqStatus.Sent,
  ResponsesReceived: RfqStatus.ResponsesReceived,
  Compared: RfqStatus.Compared,
  Approved: RfqStatus.Approved,
  Cancelled: RfqStatus.Cancelled,
  Converted: RfqStatus.Converted,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v == null ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  return v == null || v === '' ? null : String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, d = 0): number {
  const v = o[camel] ?? o[pascal];
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : d;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string): boolean {
  return Boolean(o[camel] ?? o[pascal]);
}

function normalizeListItem(raw: unknown): RfqListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    rfqDate: str(o, 'rfqDate', 'RfqDate'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), RFQ_STATUS, RfqStatus.Draft),
    purchaseRequestDocumentNo: strNull(o, 'purchaseRequestDocumentNo', 'PurchaseRequestDocumentNo'),
    supplierCount: num(o, 'supplierCount', 'SupplierCount'),
    itemCount: num(o, 'itemCount', 'ItemCount'),
    winnerSupplierNameAr: strNull(o, 'winnerSupplierNameAr', 'WinnerSupplierNameAr'),
    winnerSupplierNameEn: strNull(o, 'winnerSupplierNameEn', 'WinnerSupplierNameEn'),
  };
}

function normalizeItem(raw: unknown): RfqItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    unitPublicId:
      normalizeGuidString(str(o, 'unitPublicId', 'UnitPublicId')) || str(o, 'unitPublicId', 'UnitPublicId'),
    unitNameAr: str(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: str(o, 'unitNameEn', 'UnitNameEn'),
    qty: num(o, 'qty', 'Qty'),
  };
}

function normalizeSupplier(raw: unknown): RfqSupplierDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    supplierPartnerPublicId:
      normalizeGuidString(str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId')) ||
      str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
  };
}

function normalizeQuoteLine(raw: unknown): SupplierQuotationLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    rfqItemPublicId:
      normalizeGuidString(str(o, 'rfqItemPublicId', 'RfqItemPublicId')) ||
      str(o, 'rfqItemPublicId', 'RfqItemPublicId'),
    unitPrice: num(o, 'unitPrice', 'UnitPrice'),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount'),
    taxAmount: num(o, 'taxAmount', 'TaxAmount'),
    lineTotal: num(o, 'lineTotal', 'LineTotal'),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal'),
  };
}

function normalizeQuote(raw: unknown): SupplierQuotationDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    supplierPartnerPublicId:
      normalizeGuidString(str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId')) ||
      str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    responseDate: str(o, 'responseDate', 'ResponseDate'),
    deliveryDate: strNull(o, 'deliveryDate', 'DeliveryDate'),
    leadTimeDays: num(o, 'leadTimeDays', 'LeadTimeDays', 0) || null,
    paymentTerms: strNull(o, 'paymentTerms', 'PaymentTerms'),
    rankingScore: num(o, 'rankingScore', 'RankingScore'),
    isRecommended: bool(o, 'isRecommended', 'IsRecommended'),
    isWinner: bool(o, 'isWinner', 'IsWinner'),
    totalNet: num(o, 'totalNet', 'TotalNet'),
    lines: linesRaw.map(normalizeQuoteLine),
  };
}

function normalizeDetail(raw: unknown): RfqDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    purchaseRequestPublicId: strNull(o, 'purchaseRequestPublicId', 'PurchaseRequestPublicId'),
    purchaseRequestDocumentNo: strNull(o, 'purchaseRequestDocumentNo', 'PurchaseRequestDocumentNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), RFQ_STATUS, RfqStatus.Draft),
    rfqDate: str(o, 'rfqDate', 'RfqDate'),
    responseDeadline: strNull(o, 'responseDeadline', 'ResponseDeadline'),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    winnerSupplierQuotationPublicId: strNull(o, 'winnerSupplierQuotationPublicId', 'WinnerSupplierQuotationPublicId'),
    convertedPurchaseOrderPublicId: strNull(o, 'convertedPurchaseOrderPublicId', 'ConvertedPurchaseOrderPublicId'),
    items: ((o['items'] ?? o['Items'] ?? []) as unknown[]).map(normalizeItem),
    suppliers: ((o['suppliers'] ?? o['Suppliers'] ?? []) as unknown[]).map(normalizeSupplier),
    quotations: ((o['quotations'] ?? o['Quotations'] ?? []) as unknown[]).map(normalizeQuote),
  };
}

@Injectable({ providedIn: 'root' })
export class RfqsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/rfqs';

  listPaged(query: RfqsListQuery): Observable<PagedResult<RfqListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.fromUtc?.trim()) params = params.set('FromUtc', query.fromUtc.trim());
    if (query.toUtc?.trim()) params = params.set('ToUtc', query.toUtc.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const itemsRaw = (o['items'] ?? o['Items'] ?? []) as unknown[];
        return {
          items: itemsRaw.map(normalizeListItem),
          pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
          pageSize: num(o, 'pageSize', 'PageSize', query.pageSize),
          totalCount: num(o, 'totalCount', 'TotalCount', 0),
          totalPages: num(o, 'totalPages', 'TotalPages', 0),
        };
      }),
    );
  }

  getByPublicId(publicId: string): Observable<RfqDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map(normalizeDetail));
  }

  createFromPurchaseRequest(payload: {
    purchaseRequestPublicId: string;
    supplierPartnerPublicIds: string[];
    responseDeadline?: string | null;
    notesAr?: string | null;
    notesEn?: string | null;
  }): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/from-purchase-request`, {
        PurchaseRequestPublicId: payload.purchaseRequestPublicId,
        purchaseRequestPublicId: payload.purchaseRequestPublicId,
        SupplierPartnerPublicIds: payload.supplierPartnerPublicIds,
        supplierPartnerPublicIds: payload.supplierPartnerPublicIds,
        ResponseDeadline: payload.responseDeadline ?? null,
        responseDeadline: payload.responseDeadline ?? null,
        NotesAr: payload.notesAr ?? null,
        notesAr: payload.notesAr ?? null,
        NotesEn: payload.notesEn ?? null,
        notesEn: payload.notesEn ?? null,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  submitSupplierQuotation(payload: {
    rfqPublicId: string;
    supplierPartnerPublicId: string;
    deliveryDate?: string | null;
    leadTimeDays?: number | null;
    paymentTerms?: string | null;
    notesAr?: string | null;
    notesEn?: string | null;
    lines: {
      rfqItemPublicId: string;
      unitPrice: number;
      discountAmount: number;
      taxAmount: number;
      lineTotal: number;
      netLineTotal: number;
    }[];
  }): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(payload.rfqPublicId)}/supplier-quotations`, {
        RfqPublicId: payload.rfqPublicId,
        rfqPublicId: payload.rfqPublicId,
        SupplierPartnerPublicId: payload.supplierPartnerPublicId,
        supplierPartnerPublicId: payload.supplierPartnerPublicId,
        DeliveryDate: payload.deliveryDate ?? null,
        deliveryDate: payload.deliveryDate ?? null,
        LeadTimeDays: payload.leadTimeDays ?? null,
        leadTimeDays: payload.leadTimeDays ?? null,
        PaymentTerms: payload.paymentTerms ?? null,
        paymentTerms: payload.paymentTerms ?? null,
        NotesAr: payload.notesAr ?? null,
        notesAr: payload.notesAr ?? null,
        NotesEn: payload.notesEn ?? null,
        notesEn: payload.notesEn ?? null,
        Lines: payload.lines.map((l) => ({
          RfqItemPublicId: l.rfqItemPublicId,
          rfqItemPublicId: l.rfqItemPublicId,
          UnitPrice: l.unitPrice,
          unitPrice: l.unitPrice,
          DiscountAmount: l.discountAmount,
          discountAmount: l.discountAmount,
          TaxAmount: l.taxAmount,
          taxAmount: l.taxAmount,
          LineTotal: l.lineTotal,
          lineTotal: l.lineTotal,
          NetLineTotal: l.netLineTotal,
          netLineTotal: l.netLineTotal,
        })),
        lines: payload.lines,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  selectWinner(rfqPublicId: string, supplierQuotationPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(rfqPublicId)}/select-winner`, {
        SupplierQuotationPublicId: supplierQuotationPublicId,
        supplierQuotationPublicId,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  convertToPurchaseOrder(rfqPublicId: string): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(
        `${this.base}/${encodeURIComponent(rfqPublicId)}/convert-to-purchase-order`,
        {},
      )
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }
}
