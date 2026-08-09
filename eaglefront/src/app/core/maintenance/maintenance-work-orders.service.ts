import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import {
  normalizeMaintenanceWorkOrderDetail,
  normalizeMaintenanceWorkOrderSummary,
  normalizeMaintenanceWorkOrderTeardownLog,
  normalizeOpenBySerial,
  normalizePagedMaintenanceWorkOrders,
  normalizeSerialTimeline,
  parseMaintenanceWorkOrderStatus,
} from './maintenance-work-order-dto-normalize';

function normalizeTimeline(raw: unknown): import('./maintenance-work-order.model').MaintenanceTimelineDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const historyRaw = (r['history'] ?? r['History'] ?? []) as unknown[];
  const statusRaw = (r['statusHistory'] ?? r['StatusHistory'] ?? []) as unknown[];
  const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : v == null ? fb : String(v));
  const num = (v: unknown, fb = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };
  return {
    history: historyRaw.map((item) => {
      const h = (item ?? {}) as Record<string, unknown>;
      return {
        publicId: str(h['publicId'] ?? h['PublicId']),
        action: num(h['action'] ?? h['Action']),
        description: (h['description'] ?? h['Description']) as string | null | undefined,
        occurredAt: str(h['occurredAt'] ?? h['OccurredAt']),
        occurredBy: (h['occurredBy'] ?? h['OccurredBy']) as number | null | undefined,
      };
    }),
    statusHistory: statusRaw.map((item) => {
      const s = (item ?? {}) as Record<string, unknown>;
      return {
        publicId: str(s['publicId'] ?? s['PublicId']),
        fromStatus:
          s['fromStatus'] != null || s['FromStatus'] != null
            ? parseMaintenanceWorkOrderStatus(s['fromStatus'] ?? s['FromStatus'])
            : null,
        toStatus: parseMaintenanceWorkOrderStatus(s['toStatus'] ?? s['ToStatus']),
        reason: (s['reason'] ?? s['Reason']) as string | null | undefined,
        changedAt: str(s['changedAt'] ?? s['ChangedAt']),
        changedBy: (s['changedBy'] ?? s['ChangedBy']) as number | null | undefined,
      };
    }),
  };
}

function normalizeAttachments(raw: unknown): import('./maintenance-work-order.model').MaintenanceAttachmentDto[] {
  const list = (raw ?? []) as unknown[];
  return list.map((item) => {
    const r = (item ?? {}) as Record<string, unknown>;
    const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : v == null ? fb : String(v));
    const num = (v: unknown, fb = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fb;
    };
    return {
      publicId: str(r['publicId'] ?? r['PublicId']),
      workOrderPublicId: str(r['workOrderPublicId'] ?? r['WorkOrderPublicId']),
      attachmentType: num(r['attachmentType'] ?? r['AttachmentType']),
      fileName: str(r['fileName'] ?? r['FileName']),
      filePath: str(r['filePath'] ?? r['FilePath']),
      fileSize: num(r['fileSize'] ?? r['FileSize']),
      caption: (r['caption'] ?? r['Caption']) as string | null | undefined,
      uploadedAt: str(r['uploadedAt'] ?? r['UploadedAt']),
    };
  });
}
import type {
  AddMaintenanceWorkOrderPartPayload,
  CreateMaintenanceInvoicePayload,
  CreateMaintenanceWorkOrderPayload,
  MaintenanceWorkOrderDetailDto,
  MaintenanceWorkOrderListItemDto,
  MaintenanceWorkOrderSummaryDto,
  MaintenanceWorkOrderTeardownLogDto,
  MaintenanceWorkOrdersListQuery,
  OpenMaintenanceWorkOrderBySerialDto,
  PatchMaintenanceWorkOrderTeardownLogLinePayload,
  SerialInventoryTimelineItemDto,
  MaintenanceWorkOrdersSummaryQuery,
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

  getSummary(query?: MaintenanceWorkOrdersSummaryQuery): Observable<MaintenanceWorkOrderSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        Search: query.search?.trim(),
        BranchPublicId: query.branchPublicId?.trim(),
        WarehousePublicId: query.warehousePublicId?.trim(),
        CustomerPartnerPublicId: query.customerPartnerPublicId?.trim(),
        Status: query.status,
        SerialNo: query.serialNo?.trim(),
      });
    }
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

  getTeardownLog(publicId: string): Observable<MaintenanceWorkOrderTeardownLogDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/teardown-log`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMaintenanceWorkOrderTeardownLog(raw)));
  }

  patchTeardownLogLine(
    workOrderPublicId: string,
    linePublicId: string,
    payload: PatchMaintenanceWorkOrderTeardownLogLinePayload,
  ): Observable<string> {
    return this.http
      .patch<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(workOrderPublicId)}/teardown-log/lines/${encodeURIComponent(linePublicId)}`,
        {
          ConditionAtTeardown: payload.conditionAtTeardown,
          StorageLocationCode: payload.storageLocationCode,
          ActionTakenNotes: payload.actionTakenNotes,
        },
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          if (typeof raw === 'string') return raw;
          if (raw && typeof raw === 'object') {
            const r = raw as Record<string, unknown>;
            return String(r['publicId'] ?? r['PublicId'] ?? raw);
          }
          return String(raw);
        }),
      );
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
        CrmCustomerPublicId: payload.crmCustomerPublicId,
        AssetPublicId: payload.assetPublicId,
        CostCenterPublicId: payload.costCenterPublicId,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  update(
    workOrderPublicId: string,
    payload: { notesAr?: string | null; notesEn?: string | null; crmCustomerPublicId?: string | null; assetPublicId?: string | null },
  ): Observable<void> {
    return this.http
      .put<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}`, {
        NotesAr: payload.notesAr,
        NotesEn: payload.notesEn,
        CrmCustomerPublicId: payload.crmCustomerPublicId,
        AssetPublicId: payload.assetPublicId,
      })
      .pipe(map(() => undefined));
  }

  getTimeline(workOrderPublicId: string): Observable<import('./maintenance-work-order.model').MaintenanceTimelineDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/timeline`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTimeline(raw)));
  }

  recordInspection(workOrderPublicId: string, findings: string, diagnosis?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/inspection`, {
        Findings: findings,
        Diagnosis: diagnosis,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  submitQuotation(
    workOrderPublicId: string,
    payload: { laborAmount: number; partsAmount: number; taxAmount: number; discountAmount: number; validUntil?: string | null; notes?: string | null },
  ): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/quotation`, {
        LaborAmount: payload.laborAmount,
        PartsAmount: payload.partsAmount,
        TaxAmount: payload.taxAmount,
        DiscountAmount: payload.discountAmount,
        ValidUntil: payload.validUntil,
        Notes: payload.notes,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  requestApproval(workOrderPublicId: string, notes?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/approval/request`, { Notes: notes })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  decideApproval(workOrderPublicId: string, approvalPublicId: string, decision: number, notes?: string | null): Observable<void> {
    return this.http
      .post<unknown>(
        `${this.base}/${encodeURIComponent(workOrderPublicId)}/approval/${encodeURIComponent(approvalPublicId)}/decide`,
        { Decision: decision, Notes: notes },
      )
      .pipe(map(() => undefined));
  }

  assignTechnician(workOrderPublicId: string, technicianEmployeePublicId: string, notes?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/technician`, {
        TechnicianEmployeePublicId: technicianEmployeePublicId,
        Notes: notes,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  addLabor(workOrderPublicId: string, description: string, hours: number, rate: number): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/labor`, {
        Description: description,
        Hours: hours,
        Rate: rate,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  removeLabor(workOrderPublicId: string, laborPublicId: string): Observable<void> {
    return this.http
      .delete<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/labor/${encodeURIComponent(laborPublicId)}`)
      .pipe(map(() => undefined));
  }

  startRepair(workOrderPublicId: string): Observable<void> {
    return this.http.post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/start`, {}).pipe(map(() => undefined));
  }

  pauseRepair(workOrderPublicId: string): Observable<void> {
    return this.http.post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/pause`, {}).pipe(map(() => undefined));
  }

  resumeRepair(workOrderPublicId: string): Observable<void> {
    return this.http.post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/resume`, {}).pipe(map(() => undefined));
  }

  recordTesting(workOrderPublicId: string, result: number, notes?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/testing`, { Result: result, Notes: notes })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  recordDelivery(workOrderPublicId: string, receivedByName?: string | null, notes?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/delivery`, {
        ReceivedByName: receivedByName,
        Notes: notes,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  createWarranty(workOrderPublicId: string, startsAt: string, expiresAt: string, terms?: string | null): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/warranty`, {
        StartsAt: startsAt,
        ExpiresAt: expiresAt,
        Terms: terms,
      })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  addComment(workOrderPublicId: string, comment: string): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/comments`, { Comment: comment })
      .pipe(map((res) => unwrapApiResponse(res) ?? ''));
  }

  listAttachments(workOrderPublicId: string): Observable<import('./maintenance-work-order.model').MaintenanceAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/attachments`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeAttachments(raw)));
  }

  uploadAttachment(workOrderPublicId: string, file: File, attachmentType: number, caption?: string | null): Observable<void> {
    const form = new FormData();
    form.append('File', file);
    form.append('AttachmentType', String(attachmentType));
    if (caption) form.append('Caption', caption);
    return this.http
      .post<unknown>(`${this.base}/${encodeURIComponent(workOrderPublicId)}/attachments`, form)
      .pipe(map(() => undefined));
  }

  deleteAttachment(workOrderPublicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<unknown>(
        `${this.base}/${encodeURIComponent(workOrderPublicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map(() => undefined));
  }

  exportCsv(query: MaintenanceWorkOrdersListQuery): Observable<Blob> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.branchPublicId) params = params.set('BranchPublicId', query.branchPublicId);
    if (query.status != null) params = params.set('Status', String(query.status));
    return this.http.get(`${this.base}/export`, { params, responseType: 'blob' });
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
