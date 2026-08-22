import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { extractCreatedPublicId } from '../warehouses/warehouse-dto-normalize';
import { appendSummaryParams } from '../ui/management-summary.util';
import type {
  InventoryTransferCreatePayload,
  InventoryTransferDetailDto,
  InventoryTransferLineCreatePayload,
  InventoryTransferLineUpdatePayload,
  InventoryTransferListItemDto,
  InventoryTransferReceivePayload,
  InventoryTransferUpdatePayload,
  InventoryTransfersListQuery,
  InventoryTransfersSummaryDto,
  InventoryTransfersSummaryQuery,
} from './inventory-transfer.model';
import {
  normalizeInventoryTransferDetail,
  normalizeInventoryTransfersSummary,
  normalizePagedInventoryTransferResult,
} from './inventory-transfer-dto-normalize';
import { appendSerialFieldsToLineBody } from './inventory-transfer-line-serial.util';

function toTransferUpdateBody(p: InventoryTransferUpdatePayload): Record<string, unknown> {
  return {
    transferDate: p.transferDate,
    transportResponsible: p.transportResponsible ?? null,
    notes: p.notes ?? null,
    expectedArrivalUtc: p.expectedArrivalUtc ?? null,
    shippingCostEstimate: p.shippingCostEstimate ?? null,
    hasTransportInsurance: p.hasTransportInsurance ?? false,
    TransferDate: p.transferDate,
    TransportResponsible: p.transportResponsible ?? null,
    Notes: p.notes ?? null,
    ExpectedArrivalUtc: p.expectedArrivalUtc ?? null,
    ShippingCostEstimate: p.shippingCostEstimate ?? null,
    HasTransportInsurance: p.hasTransportInsurance ?? false,
  };
}

function toLineCreateBody(p: InventoryTransferLineCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    productPublicId: p.productPublicId,
    unitPublicId: p.unitPublicId,
    qty: p.qty,
    ProductPublicId: p.productPublicId,
    UnitPublicId: p.unitPublicId,
    Qty: p.qty,
  };
  const variant = p.productVariantPublicId?.trim();
  if (variant) {
    body['productVariantPublicId'] = variant;
    body['ProductVariantPublicId'] = variant;
  }
  const batch = p.batchPublicId?.trim();
  if (batch) {
    body['batchPublicId'] = batch;
    body['BatchPublicId'] = batch;
  }
  appendSerialFieldsToLineBody(body, p.serialNo);
  return body;
}

function toLineUpdateBody(p: InventoryTransferLineUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    unitPublicId: p.unitPublicId,
    qty: p.qty,
    UnitPublicId: p.unitPublicId,
    Qty: p.qty,
  };
  const batch = p.batchPublicId?.trim();
  if (batch) {
    body['batchPublicId'] = batch;
    body['BatchPublicId'] = batch;
  }
  appendSerialFieldsToLineBody(body, p.serialNo);
  return body;
}

@Injectable({ providedIn: 'root' })
export class InventoryTransfersService {
  private readonly http = inject(HttpClient);

  listPaged(query: InventoryTransfersListQuery): Observable<PagedResult<InventoryTransferListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const wh = query.warehousePublicId?.trim();
    if (wh) {
      params = params.set('WarehousePublicId', wh);
    }
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    const from = query.fromUtc?.trim();
    if (from) {
      params = params.set('FromUtc', from);
    }
    const to = query.toUtc?.trim();
    if (to) {
      params = params.set('ToUtc', to);
    }
    const search = query.search?.trim();
    if (search) {
      params = params.set('Search', search);
    }
    return this.http.get<ApiResponse<unknown>>('inventory/transfers', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedInventoryTransferResult(raw)),
    );
  }

  getSummary(query?: InventoryTransfersSummaryQuery): Observable<InventoryTransfersSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        WarehousePublicId: query.warehousePublicId?.trim(),
        Status: query.status,
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
        Search: query.search?.trim(),
      });
    }
    return this.http.get<ApiResponse<unknown>>('inventory/transfers/summary', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeInventoryTransfersSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<InventoryTransferDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`inventory/transfers/${encodeURIComponent(publicId)}`)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeInventoryTransferDetail(raw)),
      );
  }

  create(payload: InventoryTransferCreatePayload): Observable<string> {
    const transferDate = payload.transferDate;
    const body: Record<string, unknown> = {
      fromWarehousePublicId: payload.fromWarehousePublicId,
      toWarehousePublicId: payload.toWarehousePublicId,
      transferDate,
      FromWarehousePublicId: payload.fromWarehousePublicId,
      ToWarehousePublicId: payload.toWarehousePublicId,
      TransferDate: transferDate,
    };
    const stockRequestId = payload.stockRequestPublicId?.trim();
    if (stockRequestId) {
      body['stockRequestPublicId'] = stockRequestId;
      body['StockRequestPublicId'] = stockRequestId;
    }
    return this.http
      .post<ApiResponse<unknown>>('inventory/transfers', body)
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  update(publicId: string, payload: InventoryTransferUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `inventory/transfers/${encodeURIComponent(publicId)}`,
        toTransferUpdateBody(payload),
      )
      .pipe(map(() => undefined));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`inventory/transfers/${encodeURIComponent(publicId)}`)
      .pipe(map(() => undefined));
  }

  addLine(transferPublicId: string, payload: InventoryTransferLineCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `inventory/transfers/${encodeURIComponent(transferPublicId)}/lines`,
        toLineCreateBody(payload),
      )
      .pipe(map((res) => extractCreatedPublicId(unwrapApiResponse(res))));
  }

  updateLine(
    transferPublicId: string,
    linePublicId: string,
    payload: InventoryTransferLineUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `inventory/transfers/${encodeURIComponent(transferPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
        toLineUpdateBody(payload),
      )
      .pipe(map(() => undefined));
  }

  removeLine(transferPublicId: string, linePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `inventory/transfers/${encodeURIComponent(transferPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
      )
      .pipe(map(() => undefined));
  }

  post(transferPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`inventory/transfers/${encodeURIComponent(transferPublicId)}/post`, {})
      .pipe(map(() => undefined));
  }

  cancel(transferPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`inventory/transfers/${encodeURIComponent(transferPublicId)}/cancel`, {})
      .pipe(map(() => undefined));
  }

  receive(transferPublicId: string, payload: InventoryTransferReceivePayload): Observable<void> {
    const body = {
      receivedAtUtc: payload.receivedAtUtc ?? null,
      receiptNotes: payload.receiptNotes ?? null,
      reportDiscrepancies: payload.reportDiscrepancies,
      lines: payload.lines.map((l) => ({
        linePublicId: l.linePublicId,
        receivedQty: l.receivedQty,
        lineNote: l.lineNote ?? null,
      })),
      ReceivedAtUtc: payload.receivedAtUtc ?? null,
      ReceiptNotes: payload.receiptNotes ?? null,
      ReportDiscrepancies: payload.reportDiscrepancies,
      Lines: payload.lines.map((l) => ({
        LinePublicId: l.linePublicId,
        ReceivedQty: l.receivedQty,
        LineNote: l.lineNote ?? null,
      })),
    };
    return this.http
      .post<ApiResponse<unknown>>(
        `inventory/transfers/${encodeURIComponent(transferPublicId)}/receive`,
        body,
      )
      .pipe(map(() => undefined));
  }
}
