import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  normalizeMaintenanceWorkOrderDetail,
  normalizeMaintenanceWorkOrderSummary,
  normalizeOpenBySerial,
  normalizePagedMaintenanceWorkOrders,
  normalizeSerialTimeline,
} from './maintenance-work-order-dto-normalize';
import type {
  AddMaintenanceWorkOrderPartPayload,
  CreateMaintenanceInvoicePayload,
  CreateMaintenanceWorkOrderPayload,
  MaintenanceWorkOrderDetailDto,
  MaintenanceWorkOrderListItemDto,
  MaintenanceWorkOrderSummaryDto,
  MaintenanceWorkOrdersListQuery,
  OpenMaintenanceWorkOrderBySerialDto,
  SerialInventoryTimelineItemDto,
} from './maintenance-work-order.model';

@Injectable({ providedIn: 'root' })
export class MaintenanceWorkOrdersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'maintenance/work-orders';

  listPaged(query: MaintenanceWorkOrdersListQuery): Observable<PagedResult<MaintenanceWorkOrderListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId) params = params.set('BranchPublicId', query.branchPublicId);
    if (query.warehousePublicId) params = params.set('WarehousePublicId', query.warehousePublicId);
    if (query.customerPartnerPublicId) params = params.set('CustomerPartnerPublicId', query.customerPartnerPublicId);
    if (query.status != null) params = params.set('Status', String(query.status));
    if (query.serialNo?.trim()) params = params.set('SerialNo', query.serialNo.trim());
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedMaintenanceWorkOrders(raw)),
    );
  }

  getSummary(branchPublicId?: string): Observable<MaintenanceWorkOrderSummaryDto> {
    let params = new HttpParams();
    if (branchPublicId) params = params.set('BranchPublicId', branchPublicId);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeMaintenanceWorkOrderSummary(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<MaintenanceWorkOrderDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMaintenanceWorkOrderDetail(raw)));
  }

  getOpenBySerial(deviceProductPublicId: string, serialNo: string): Observable<OpenMaintenanceWorkOrderBySerialDto | null> {
    const params = new HttpParams()
      .set('DeviceProductPublicId', deviceProductPublicId)
      .set('SerialNo', serialNo);
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/open-by-serial`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOpenBySerial(raw)));
  }

  getSerialTimeline(productPublicId: string, serialNo: string): Observable<SerialInventoryTimelineItemDto[]> {
    const params = new HttpParams().set('ProductPublicId', productPublicId).set('SerialNo', serialNo);
    return this.http
      .get<ApiResponse<unknown>>('inventory/serials/timeline', { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeSerialTimeline(raw)));
  }

  create(payload: CreateMaintenanceWorkOrderPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(this.base, {
        BranchPublicId: payload.branchPublicId,
        WarehousePublicId: payload.warehousePublicId,
        CustomerPartnerPublicId: payload.customerPartnerPublicId,
        CurrencyPublicId: payload.currencyPublicId,
        DeviceProductPublicId: payload.deviceProductPublicId,
        SerialNo: payload.serialNo,
        NotesAr: payload.notesAr,
        NotesEn: payload.notesEn,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  addPart(workOrderPublicId: string, payload: AddMaintenanceWorkOrderPartPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/parts`, {
        ProductPublicId: payload.productPublicId,
        ProductVariantPublicId: payload.productVariantPublicId,
        UnitPublicId: payload.unitPublicId,
        Qty: payload.qty,
        UnitPrice: payload.unitPrice,
        BatchPublicId: payload.batchPublicId,
        SerialNumbers: payload.serialNumbers,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  removePart(workOrderPublicId: string, partPublicId: string): Observable<void> {
    return this.http
      .delete<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/parts/${encodeURIComponent(partPublicId)}`)
      .pipe(map(() => undefined));
  }

  complete(workOrderPublicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/complete`, {})
      .pipe(map(() => undefined));
  }

  createInvoice(workOrderPublicId: string, payload: CreateMaintenanceInvoicePayload): Observable<string> {
    const form = new FormData();
    form.append('InvoiceDate', payload.invoiceDate);
    if (payload.dueDate) {
      form.append('DueDate', payload.dueDate);
    }
    form.append('ExchangeRate', String(payload.exchangeRate ?? 1));
    if (payload.paidAmount != null) {
      form.append('PaidAmount', String(payload.paidAmount));
    }
    if (payload.voucher) {
      form.append('Voucher', payload.voucher);
    }
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/invoice`, form)
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  cancel(workOrderPublicId: string): Observable<void> {
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/cancel`, {})
      .pipe(map(() => undefined));
  }
}
