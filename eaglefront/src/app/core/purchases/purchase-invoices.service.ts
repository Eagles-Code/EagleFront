import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizePagedPurchaseInvoiceResult,
  normalizePurchaseInvoiceDetail,
  normalizePurchaseInvoicesSummary,
} from './purchase-invoice-dto-normalize';
import { normalizePurchaseOrderListItem } from './purchase-order-dto-normalize';
import type { PurchaseOrderListItemDto } from './purchase-order.model';
import type {
  LandedCostAllocationPreviewDto,
  PostPurchaseInvoicePayload,
  PurchaseInvoiceDetailDto,
  PurchaseInvoiceDraftPayload,
  PurchaseInvoiceExtraCostInput,
  PurchaseInvoiceListItemDto,
  PurchaseInvoicesListQuery,
  PurchaseInvoicesSummaryDto,
  PurchaseInvoicesSummaryQuery,
  LandedCostAllocationMethodValue,
} from './purchase-invoice.model';

@Injectable({ providedIn: 'root' })
export class PurchaseInvoicesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'purchases/invoices';

  listPaged(query: PurchaseInvoicesListQuery): Observable<PagedResult<PurchaseInvoiceListItemDto>> {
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
      map((raw) => normalizePagedPurchaseInvoiceResult(raw)),
    );
  }

  getSummary(query?: PurchaseInvoicesSummaryQuery): Observable<PurchaseInvoicesSummaryDto> {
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
      map((raw) => normalizePurchaseInvoicesSummary(raw)),
    );
  }

  listEligiblePurchaseOrders(forInvoicePublicId?: string | null): Observable<PurchaseOrderListItemDto[]> {
    let params = new HttpParams();
    if (forInvoicePublicId?.trim()) {
      params = params.set('ForInvoicePublicId', forInvoicePublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/eligible-purchase-orders`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const items = Array.isArray(raw) ? raw : [];
        return items.map(normalizePurchaseOrderListItem);
      }),
    );
  }

  getByPublicId(publicId: string): Observable<PurchaseInvoiceDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePurchaseInvoiceDetail(raw)));
  }

  previewLandedCost(payload: {
    allocationMethod: LandedCostAllocationMethodValue;
    extraCosts: PurchaseInvoiceExtraCostInput[];
    lines: {
      productPublicId?: string | null;
      qty: number;
      netLineTotal: number;
      taxAmount: number;
      allocatedLandedCost?: number;
    }[];
  }): Observable<LandedCostAllocationPreviewDto> {
    return this.http
      .post<ApiResponse<LandedCostAllocationPreviewDto>>(`${this.base}/landed-cost/preview`, {
        AllocationMethod: payload.allocationMethod,
        allocationMethod: payload.allocationMethod,
        ExtraCosts: payload.extraCosts.map((c) => ({
          CostType: c.costType,
          costType: c.costType,
          Amount: c.amount,
          amount: c.amount,
          IsCapitalizable: c.isCapitalizable,
          isCapitalizable: c.isCapitalizable,
          ExpenseAccountPublicId: c.expenseAccountPublicId ?? null,
          expenseAccountPublicId: c.expenseAccountPublicId ?? null,
          NotesAr: c.notesAr ?? null,
          notesAr: c.notesAr ?? null,
          NotesEn: c.notesEn ?? null,
          notesEn: c.notesEn ?? null,
        })),
        extraCosts: payload.extraCosts,
        Lines: payload.lines.map((l) => ({
          ProductPublicId: l.productPublicId ?? null,
          productPublicId: l.productPublicId ?? null,
          Qty: l.qty,
          qty: l.qty,
          NetLineTotal: l.netLineTotal,
          netLineTotal: l.netLineTotal,
          TaxAmount: l.taxAmount,
          taxAmount: l.taxAmount,
          AllocatedLandedCost: l.allocatedLandedCost ?? 0,
          allocatedLandedCost: l.allocatedLandedCost ?? 0,
        })),
        lines: payload.lines,
      })
      .pipe(map((res) => unwrapApiResponse(res)));
  }

  createDraft(payload: PurchaseInvoiceDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/draft`, this.toBody(payload))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateDraft(publicId: string, payload: PurchaseInvoiceDraftPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        publicId,
        ...this.toBody(payload),
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  post(publicId: string, payload?: PostPurchaseInvoicePayload): Observable<void> {
    const body: Record<string, unknown> = {};
    if (payload?.paymentSafePublicId?.trim()) {
      body['PaymentSafePublicId'] = payload.paymentSafePublicId.trim();
      body['paymentSafePublicId'] = payload.paymentSafePublicId.trim();
    }
    if (payload?.paymentBankAccountPublicId?.trim()) {
      body['PaymentBankAccountPublicId'] = payload.paymentBankAccountPublicId.trim();
      body['paymentBankAccountPublicId'] = payload.paymentBankAccountPublicId.trim();
    }
    if (payload?.paymentElectronicWalletPublicId?.trim()) {
      body['PaymentElectronicWalletPublicId'] = payload.paymentElectronicWalletPublicId.trim();
      body['paymentElectronicWalletPublicId'] = payload.paymentElectronicWalletPublicId.trim();
    }
    if (payload?.paymentMethod != null) {
      body['PaymentMethod'] = payload.paymentMethod;
      body['paymentMethod'] = payload.paymentMethod;
    }
    if (payload?.paymentInstrumentNo?.trim()) {
      body['PaymentInstrumentNo'] = payload.paymentInstrumentNo.trim();
      body['paymentInstrumentNo'] = payload.paymentInstrumentNo.trim();
    }
    if (payload?.idempotencyKey?.trim()) {
      body['IdempotencyKey'] = payload.idempotencyKey.trim();
      body['idempotencyKey'] = payload.idempotencyKey.trim();
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, body)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  private toBody(payload: PurchaseInvoiceDraftPayload): Record<string, unknown> {
    return {
      BranchPublicId: payload.branchPublicId,
      branchPublicId: payload.branchPublicId,
      WarehousePublicId: payload.warehousePublicId,
      warehousePublicId: payload.warehousePublicId,
      SupplierPartnerPublicId: payload.supplierPartnerPublicId,
      supplierPartnerPublicId: payload.supplierPartnerPublicId,
      CurrencyPublicId: payload.currencyPublicId,
      currencyPublicId: payload.currencyPublicId,
      SettlementTerms: payload.settlementTerms,
      settlementTerms: payload.settlementTerms,
      InvoiceDate: payload.invoiceDate,
      invoiceDate: payload.invoiceDate,
      DueDate: payload.dueDate ?? null,
      dueDate: payload.dueDate ?? null,
      SupplierInvoiceNo: payload.supplierInvoiceNo ?? null,
      supplierInvoiceNo: payload.supplierInvoiceNo ?? null,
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
      TaxAccountPublicId: payload.taxAccountPublicId ?? null,
      taxAccountPublicId: payload.taxAccountPublicId ?? null,
      DiscountAccountPublicId: payload.discountAccountPublicId ?? null,
      discountAccountPublicId: payload.discountAccountPublicId ?? null,
      PurchaseAccountPublicId: payload.purchaseAccountPublicId ?? null,
      purchaseAccountPublicId: payload.purchaseAccountPublicId ?? null,
      PurchaseOrderPublicId: payload.purchaseOrderPublicId ?? null,
      purchaseOrderPublicId: payload.purchaseOrderPublicId ?? null,
      GoodsReceiptPublicId: payload.goodsReceiptPublicId ?? null,
      goodsReceiptPublicId: payload.goodsReceiptPublicId ?? null,
      LandedCostAllocationMethod: payload.landedCostAllocationMethod ?? 2,
      landedCostAllocationMethod: payload.landedCostAllocationMethod ?? 2,
      ExtraCosts: (payload.extraCosts ?? []).map((c) => ({
        CostType: c.costType,
        costType: c.costType,
        Amount: c.amount,
        amount: c.amount,
        IsCapitalizable: c.isCapitalizable,
        isCapitalizable: c.isCapitalizable,
        ExpenseAccountPublicId: c.expenseAccountPublicId ?? null,
        expenseAccountPublicId: c.expenseAccountPublicId ?? null,
        NotesAr: c.notesAr ?? null,
        notesAr: c.notesAr ?? null,
        NotesEn: c.notesEn ?? null,
        notesEn: c.notesEn ?? null,
      })),
      extraCosts: payload.extraCosts ?? [],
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
        BatchPublicId: l.batchPublicId ?? null,
        batchPublicId: l.batchPublicId ?? null,
        BatchNo: l.batchNo ?? null,
        batchNo: l.batchNo ?? null,
        ProductionDate: l.productionDate ?? null,
        productionDate: l.productionDate ?? null,
        ExpiryDate: l.expiryDate ?? null,
        expiryDate: l.expiryDate ?? null,
        SerialNo: l.serialNo ?? null,
        serialNo: l.serialNo ?? null,
        Taxes: l.taxes?.map((t) => ({
          TaxRatePublicId: t.taxRatePublicId,
          taxRatePublicId: t.taxRatePublicId,
          TaxRateSnapshot: t.taxRateSnapshot,
          taxRateSnapshot: t.taxRateSnapshot,
          TaxAmount: t.taxAmount,
          taxAmount: t.taxAmount,
        })),
        taxes: l.taxes,
        AllocatedLandedCost: l.allocatedLandedCost ?? 0,
        allocatedLandedCost: l.allocatedLandedCost ?? 0,
      })),
      lines: payload.lines,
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
