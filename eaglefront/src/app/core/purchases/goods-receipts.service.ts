import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { DocumentStatus, type DocumentStatusValue } from './purchase-order.model';
import type {
  CreateGoodsReceiptDraftPayload,
  GoodsReceiptDetailDto,
  GoodsReceiptLineDto,
  GoodsReceiptListItemDto,
  GoodsReceiptsListQuery,
} from './goods-receipt.model';

const DOC_STATUS: Record<string, DocumentStatusValue> = {
  Draft: DocumentStatus.Draft,
  Posted: DocumentStatus.Posted,
  Cancelled: DocumentStatus.Cancelled,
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

function normalizeListItem(raw: unknown): GoodsReceiptListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    receiptDate: str(o, 'receiptDate', 'ReceiptDate'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    purchaseOrderDocumentNo: str(o, 'purchaseOrderDocumentNo', 'PurchaseOrderDocumentNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    lineCount: num(o, 'lineCount', 'LineCount'),
    totalQty: num(o, 'totalQty', 'TotalQty'),
  };
}

function normalizeLine(raw: unknown): GoodsReceiptLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    purchaseOrderItemPublicId:
      normalizeGuidString(str(o, 'purchaseOrderItemPublicId', 'PurchaseOrderItemPublicId')) ||
      str(o, 'purchaseOrderItemPublicId', 'PurchaseOrderItemPublicId'),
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
    orderedQty: num(o, 'orderedQty', 'OrderedQty'),
    previouslyReceivedQty: num(o, 'previouslyReceivedQty', 'PreviouslyReceivedQty'),
    remainingQty: num(o, 'remainingQty', 'RemainingQty'),
    invoicedQty: num(o, 'invoicedQty', 'InvoicedQty'),
    pendingInvoiceQty: num(o, 'pendingInvoiceQty', 'PendingInvoiceQty'),
    unitCost: num(o, 'unitCost', 'UnitCost'),
    lineCost: num(o, 'lineCost', 'LineCost'),
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    serialNo: strNull(o, 'serialNo', 'SerialNo'),
  };
}

function normalizeDetail(raw: unknown): GoodsReceiptDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    supplierPartnerPublicId:
      normalizeGuidString(str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId')) ||
      str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    purchaseOrderPublicId:
      normalizeGuidString(str(o, 'purchaseOrderPublicId', 'PurchaseOrderPublicId')) ||
      str(o, 'purchaseOrderPublicId', 'PurchaseOrderPublicId'),
    purchaseOrderDocumentNo: str(o, 'purchaseOrderDocumentNo', 'PurchaseOrderDocumentNo'),
    receiptDate: str(o, 'receiptDate', 'ReceiptDate'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    qualityInspectionStatus: num(o, 'qualityInspectionStatus', 'QualityInspectionStatus', 1),
    receivingNotesAr: strNull(o, 'receivingNotesAr', 'ReceivingNotesAr'),
    receivingNotesEn: strNull(o, 'receivingNotesEn', 'ReceivingNotesEn'),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    lines: linesRaw.map(normalizeLine),
  };
}

@Injectable({ providedIn: 'root' })
export class GoodsReceiptsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/goods-receipts';

  listPaged(query: GoodsReceiptsListQuery): Observable<PagedResult<GoodsReceiptListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.purchaseOrderPublicId?.trim()) {
      params = params.set('PurchaseOrderPublicId', query.purchaseOrderPublicId.trim());
    }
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

  getByPublicId(publicId: string): Observable<GoodsReceiptDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map(normalizeDetail));
  }

  createDraft(payload: CreateGoodsReceiptDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, {
        PurchaseOrderPublicId: payload.purchaseOrderPublicId,
        purchaseOrderPublicId: payload.purchaseOrderPublicId,
        WarehousePublicId: payload.warehousePublicId ?? null,
        warehousePublicId: payload.warehousePublicId ?? null,
        ReceiptDate: payload.receiptDate,
        receiptDate: payload.receiptDate,
        QualityInspectionStatus: payload.qualityInspectionStatus ?? 1,
        qualityInspectionStatus: payload.qualityInspectionStatus ?? 1,
        ReceivingNotesAr: payload.receivingNotesAr ?? null,
        receivingNotesAr: payload.receivingNotesAr ?? null,
        ReceivingNotesEn: payload.receivingNotesEn ?? null,
        receivingNotesEn: payload.receivingNotesEn ?? null,
        NotesAr: payload.notesAr ?? null,
        notesAr: payload.notesAr ?? null,
        NotesEn: payload.notesEn ?? null,
        notesEn: payload.notesEn ?? null,
        Lines: payload.lines.map((l) => ({
          PurchaseOrderItemPublicId: l.purchaseOrderItemPublicId,
          purchaseOrderItemPublicId: l.purchaseOrderItemPublicId,
          Qty: l.qty,
          qty: l.qty,
          BatchNo: l.batchNo ?? null,
          batchNo: l.batchNo ?? null,
          ExpiryDate: l.expiryDate ?? null,
          expiryDate: l.expiryDate ?? null,
          ProductionDate: l.productionDate ?? null,
          productionDate: l.productionDate ?? null,
          SerialNo: l.serialNo ?? null,
          serialNo: l.serialNo ?? null,
        })),
        lines: payload.lines,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  post(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
