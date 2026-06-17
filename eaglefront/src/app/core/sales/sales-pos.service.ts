import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeSalesInvoiceDetail } from './sales-invoice-dto-normalize';
import type { SalesInvoiceDetailDto } from './sales-invoice.model';
import { normalizeProductSaleScanResult, normalizeSalesLineAvailableQty } from './sales-pos-dto-normalize';
import type {
  CreatePosDraftPayload,
  PosLinePayload,
  ProductSaleScanResultDto,
  SalesLineAvailableQtyDto,
  UpdatePosDraftHeaderPayload,
} from './sales-pos.model';

@Injectable({ providedIn: 'root' })
export class SalesPosService {
  private readonly http = inject(HttpClient);
  private readonly base = 'sales/pos';

  scan(warehousePublicId: string, barcode: string): Observable<ProductSaleScanResultDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/scan`, {
        WarehousePublicId: warehousePublicId,
        warehousePublicId,
        Barcode: barcode,
        barcode,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProductSaleScanResult(raw)));
  }

  validateLineQty(
    warehousePublicId: string,
    productPublicId: string,
    unitPublicId: string,
    qty: number,
    productVariantPublicId?: string | null,
  ): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/validate-line-qty`, {
        WarehousePublicId: warehousePublicId,
        warehousePublicId,
        ProductPublicId: productPublicId,
        productPublicId,
        ProductVariantPublicId: productVariantPublicId ?? null,
        productVariantPublicId: productVariantPublicId ?? null,
        UnitPublicId: unitPublicId,
        unitPublicId,
        Qty: qty,
        qty,
      })
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  getLineAvailableQty(
    warehousePublicId: string,
    productPublicId: string,
    unitPublicId: string,
    productVariantPublicId?: string | null,
  ): Observable<SalesLineAvailableQtyDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/available-line-qty`, {
        WarehousePublicId: warehousePublicId,
        warehousePublicId,
        ProductPublicId: productPublicId,
        productPublicId,
        ProductVariantPublicId: productVariantPublicId ?? null,
        productVariantPublicId: productVariantPublicId ?? null,
        UnitPublicId: unitPublicId,
        unitPublicId,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesLineAvailableQty(raw)));
  }

  createDraft(payload: CreatePosDraftPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/invoices/draft`, {
        BranchPublicId: payload.branchPublicId,
        branchPublicId: payload.branchPublicId,
        WarehousePublicId: payload.warehousePublicId ?? null,
        warehousePublicId: payload.warehousePublicId ?? null,
        CustomerPartnerPublicId: payload.customerPartnerPublicId,
        customerPartnerPublicId: payload.customerPartnerPublicId,
        CurrencyPublicId: payload.currencyPublicId,
        currencyPublicId: payload.currencyPublicId,
        ShiftPublicId: payload.shiftPublicId,
        shiftPublicId: payload.shiftPublicId,
        InvoiceDate: payload.invoiceDate,
        invoiceDate: payload.invoiceDate,
        NotesAr: payload.notesAr ?? null,
        notesAr: payload.notesAr ?? null,
        NotesEn: payload.notesEn ?? null,
        notesEn: payload.notesEn ?? null,
        ExchangeRate: payload.exchangeRate ?? 1,
        exchangeRate: payload.exchangeRate ?? 1,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  getDraft(invoicePublicId: string): Observable<SalesInvoiceDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/invoices/${encodeURIComponent(invoicePublicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSalesInvoiceDetail(raw)));
  }

  updateDraftHeader(invoicePublicId: string, payload: UpdatePosDraftHeaderPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/invoices/${encodeURIComponent(invoicePublicId)}`, {
        PaidAmount: payload.paidAmount ?? 0,
        paidAmount: payload.paidAmount ?? 0,
        DiscountType: payload.discountType ?? null,
        discountType: payload.discountType ?? null,
        DiscountValue: payload.discountValue ?? 0,
        discountValue: payload.discountValue ?? 0,
        DiscountAmount: payload.discountAmount ?? 0,
        discountAmount: payload.discountAmount ?? 0,
        ExtraAmount: payload.extraAmount ?? 0,
        extraAmount: payload.extraAmount ?? 0,
        IsDelivery: payload.isDelivery ?? false,
        isDelivery: payload.isDelivery ?? false,
        DeliveryDriverEmployeePublicId: payload.deliveryDriverEmployeePublicId ?? null,
        deliveryDriverEmployeePublicId: payload.deliveryDriverEmployeePublicId ?? null,
      })
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  addLine(invoicePublicId: string, line: PosLinePayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/invoices/${encodeURIComponent(invoicePublicId)}/lines`, this.lineBody(line))
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  updateLine(invoicePublicId: string, linePublicId: string, line: PosLinePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.base}/invoices/${encodeURIComponent(invoicePublicId)}/lines/${encodeURIComponent(linePublicId)}`,
        this.lineBody(line),
      )
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  deleteLine(invoicePublicId: string, linePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.base}/invoices/${encodeURIComponent(invoicePublicId)}/lines/${encodeURIComponent(linePublicId)}`,
      )
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  cancel(invoicePublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/invoices/${encodeURIComponent(invoicePublicId)}/cancel`, {})
      .pipe(
        map((res) => {
          unwrapVoidApiResponse(res);
          return undefined;
        }),
      );
  }

  private lineBody(line: PosLinePayload): Record<string, unknown> {
    return {
      ProductPublicId: line.productPublicId,
      productPublicId: line.productPublicId,
      ProductVariantPublicId: line.productVariantPublicId ?? null,
      productVariantPublicId: line.productVariantPublicId ?? null,
      UnitPublicId: line.unitPublicId,
      unitPublicId: line.unitPublicId,
      Qty: line.qty,
      qty: line.qty,
      UnitPrice: line.unitPrice,
      unitPrice: line.unitPrice,
      LineTotal: line.lineTotal,
      lineTotal: line.lineTotal,
      DiscountAmount: line.discountAmount,
      discountAmount: line.discountAmount,
      TaxAmount: line.taxAmount,
      taxAmount: line.taxAmount,
      NetLineTotal: line.netLineTotal,
      netLineTotal: line.netLineTotal,
      BarcodeSnapshot: line.barcodeSnapshot ?? null,
      barcodeSnapshot: line.barcodeSnapshot ?? null,
      BatchPublicId: line.batchPublicId ?? null,
      batchPublicId: line.batchPublicId ?? null,
      LineDiscountType: line.lineDiscountType ?? null,
      lineDiscountType: line.lineDiscountType ?? null,
      LineDiscountValue: line.lineDiscountValue ?? 0,
      lineDiscountValue: line.lineDiscountValue ?? 0,
      Taxes: line.taxes?.map((t) => ({
        TaxRatePublicId: t.taxRatePublicId,
        taxRatePublicId: t.taxRatePublicId,
        TaxRateSnapshot: t.taxRateSnapshot,
        taxRateSnapshot: t.taxRateSnapshot,
        TaxAmount: t.taxAmount,
        taxAmount: t.taxAmount,
      })),
      taxes: line.taxes,
      SerialNumbers: line.serialNumbers ?? null,
      serialNumbers: line.serialNumbers ?? null,
    };
  }
}
