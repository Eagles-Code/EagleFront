import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import type {
  HrRequestAttachmentDto,
  HrRequestCreatePayload,
  HrRequestDetailDto,
  HrRequestListItemDto,
  HrRequestListQuery,
  HrRequestsSummaryQuery,
} from '../models/hr-request.model';

function s(raw: unknown, ...keys: string[]): string {
  const o = raw as Record<string, unknown>;
  for (const key of keys) {
    const value = o[key];
    if (typeof value === 'string') {
      return value;
    }
  }
  return '';
}

function n(raw: unknown, ...keys: string[]): number | null {
  const o = raw as Record<string, unknown>;
  for (const key of keys) {
    const value = o[key];
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function normalizeListItem(raw: unknown): HrRequestListItemDto {
  return {
    publicId: s(raw, 'publicId', 'PublicId'),
    requestNo: s(raw, 'requestNo', 'RequestNo', 'code', 'Code'),
    requestType: (n(raw, 'requestType', 'RequestType') ?? 1) as HrRequestListItemDto['requestType'],
    status: (n(raw, 'status', 'Status') ?? 2) as HrRequestListItemDto['status'],
    employeePublicId: s(raw, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: s(raw, 'employeeCode', 'EmployeeCode'),
    employeeNameAr: s(raw, 'employeeNameAr', 'EmployeeNameAr'),
    employeeNameEn: s(raw, 'employeeNameEn', 'EmployeeNameEn'),
    title: s(raw, 'title', 'Title') || null,
    amount: n(raw, 'amount', 'Amount'),
    quantity: n(raw, 'quantity', 'Quantity'),
    createdAt: s(raw, 'createdAt', 'CreatedAt') || null,
  };
}

function normalizeAttachment(raw: unknown): HrRequestAttachmentDto {
  return {
    publicId: s(raw, 'publicId', 'PublicId'),
    hrRequestPublicId: s(raw, 'hrRequestPublicId', 'HrRequestPublicId'),
    fileName: s(raw, 'fileName', 'FileName'),
    filePath: s(raw, 'filePath', 'FilePath'),
    fileSize: n(raw, 'fileSize', 'FileSize') ?? 0,
    uploadedAt: s(raw, 'uploadedAt', 'UploadedAt') || null,
  };
}

function normalizeAttachmentList(raw: unknown): HrRequestAttachmentDto[] {
  return Array.isArray(raw) ? raw.map(normalizeAttachment) : [];
}

export interface HrRequestsSummaryDto {
  total: number;
  pendingApproval: number;
  approved: number;
  rejected: number;
}

function normalizeSummary(raw: unknown): HrRequestsSummaryDto {
  const o = raw as Record<string, unknown>;
  return {
    total: Number(o['total'] ?? o['Total'] ?? 0),
    pendingApproval: Number(o['pendingApproval'] ?? o['PendingApproval'] ?? 0),
    approved: Number(o['approved'] ?? o['Approved'] ?? 0),
    rejected: Number(o['rejected'] ?? o['Rejected'] ?? 0),
  };
}

function normalizeDetail(raw: unknown): HrRequestDetailDto {
  const base = normalizeListItem(raw);
  return {
    ...base,
    reason: s(raw, 'reason', 'Reason') || null,
    fromDate: s(raw, 'fromDate', 'FromDate') || null,
    toDate: s(raw, 'toDate', 'ToDate') || null,
    fromDateTime: s(raw, 'fromDateTime', 'FromDateTime') || null,
    toDateTime: s(raw, 'toDateTime', 'ToDateTime') || null,
    repaymentMonths: n(raw, 'repaymentMonths', 'RepaymentMonths'),
    deductionStartMonth: s(raw, 'deductionStartMonth', 'DeductionStartMonth') || null,
    payloadJson: s(raw, 'payloadJson', 'PayloadJson') || null,
    approvedBy: n(raw, 'approvedBy', 'ApprovedBy'),
    approvedAt: s(raw, 'approvedAt', 'ApprovedAt') || null,
    rejectedBy: n(raw, 'rejectedBy', 'RejectedBy'),
    rejectedAt: s(raw, 'rejectedAt', 'RejectedAt') || null,
    rejectionReason: s(raw, 'rejectionReason', 'RejectionReason') || null,
  };
}

function normalizePaged(raw: unknown): PagedResult<HrRequestListItemDto> {
  const o = raw as {
    items?: unknown[];
    Items?: unknown[];
    pageNumber?: number;
    PageNumber?: number;
    pageSize?: number;
    PageSize?: number;
    totalCount?: number;
    TotalCount?: number;
    totalPages?: number;
    TotalPages?: number;
  };
  const items = Array.isArray(o.items) ? o.items : Array.isArray(o.Items) ? o.Items : [];
  return {
    items: items.map(normalizeListItem),
    pageNumber: o.pageNumber ?? o.PageNumber ?? 1,
    pageSize: o.pageSize ?? o.PageSize ?? 10,
    totalCount: o.totalCount ?? o.TotalCount ?? items.length,
    totalPages: o.totalPages ?? o.TotalPages ?? 1,
  };
}

function ensureVoid(res: ApiResponse<unknown>): void {
  if (res.succeeded) {
    return;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

function toCreateBody(p: HrRequestCreatePayload): Record<string, unknown> {
  return {
    RequestType: p.requestType,
    EmployeePublicId: p.employeePublicId,
    Title: p.title?.trim() || null,
    Reason: p.reason?.trim() || null,
    FromDate: p.fromDate || null,
    ToDate: p.toDate || null,
    FromDateTime: p.fromDateTime || null,
    ToDateTime: p.toDateTime || null,
    Amount: p.amount ?? null,
    Quantity: p.quantity ?? null,
    RepaymentMonths: p.repaymentMonths ?? null,
    DeductionStartMonth: p.deductionStartMonth || null,
    PayloadJson: p.payloadJson?.trim() || null,
    SaveAsDraft: p.saveAsDraft ?? false,
  };
}

@Injectable({ providedIn: 'root' })
export class HrRequestsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/requests';

  list(query: HrRequestListQuery): Observable<PagedResult<HrRequestListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.requestType) {
      params = params.set('RequestType', String(query.requestType));
    }
    if (query.status) {
      params = params.set('Status', String(query.status));
    }
    if (query.employeePublicId?.trim()) {
      params = params.set('EmployeePublicId', query.employeePublicId);
    }
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }
    if (query.fromUtc?.trim()) {
      params = params.set('FromUtc', query.fromUtc.trim());
    }
    if (query.toUtc?.trim()) {
      params = params.set('ToUtc', query.toUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(map(unwrapApiResponse), map(normalizePaged));
  }

  getSummary(query?: HrRequestsSummaryQuery): Observable<HrRequestsSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        RequestType: query.requestType,
        Status: query.status,
        EmployeePublicId: query.employeePublicId?.trim(),
        Search: query.search?.trim(),
        FromUtc: query.fromUtc?.trim(),
        ToUtc: query.toUtc?.trim(),
      });
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/summary`, { params })
      .pipe(map(unwrapApiResponse), map(normalizeSummary));
  }

  getByPublicId(publicId: string): Observable<HrRequestDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map(normalizeDetail));
  }

  create(body: HrRequestCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        if (typeof raw === 'string') {
          return raw;
        }
        const publicId = s(raw, 'publicId', 'PublicId', 'id', 'Id');
        if (!publicId) {
          throw new ApiBusinessError('Missing HR request id in response', null, null);
        }
        return publicId;
      }),
    );
  }

  approve(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/approve`, {})
      .pipe(map(ensureVoid));
  }

  reject(publicId: string, rejectionReason?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/reject`, {
        RejectionReason: rejectionReason?.trim() || null,
      })
      .pipe(map(ensureVoid));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map(ensureVoid));
  }

  listAttachments(publicId: string): Observable<HrRequestAttachmentDto[]> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`).pipe(
      map((res) => extractApiList(res)),
      map(normalizeAttachmentList),
    );
  }

  uploadAttachment(publicId: string, file: File, displayName?: string | null): Observable<HrRequestAttachmentDto> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) {
      form.append('DisplayName', displayName.trim());
    }
    return this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`, form).pipe(
      map(unwrapApiResponse),
      map(normalizeAttachment),
    );
  }

  deleteAttachment(publicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map(ensureVoid));
  }

  downloadAttachment(publicId: string, attachmentPublicId: string): Observable<Blob> {
    return this.http.get(
      `${this.base}/${encodeURIComponent(publicId)}/attachments/${encodeURIComponent(attachmentPublicId)}/download`,
      { responseType: 'blob' },
    );
  }
}
