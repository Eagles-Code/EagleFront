import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  LeaveRequestAttachmentDto,
  LeaveRequestBalanceSummaryDto,
  LeaveRequestCreatePayload,
  LeaveRequestDetailDto,
  LeaveRequestListItemDto,
  LeaveRequestsListQuery,
  LeaveRequestUpdatePayload,
} from '../models/leave-request.model';
import {
  extractCreatedLeaveRequestPublicId,
  normalizeLeaveRequestAttachment,
  normalizeLeaveRequestAttachmentList,
  normalizeLeaveRequestBalanceSummary,
  normalizeLeaveRequestDetail,
  normalizePagedLeaveRequestResult,
} from './leave-request-dto-normalize';

function toCreateBody(p: LeaveRequestCreatePayload): Record<string, unknown> {
  return {
    EmployeePublicId: p.employeePublicId,
    LeaveTypePublicId: p.leaveTypePublicId,
    FromDate: p.fromDate,
    ToDate: p.toDate,
    RequestedDays: p.requestedDays,
    Reason: p.reason?.trim() || null,
  };
}

function toUpdateBody(p: LeaveRequestUpdatePayload): Record<string, unknown> {
  return {
    LeaveTypePublicId: p.leaveTypePublicId,
    FromDate: p.fromDate,
    ToDate: p.toDate,
    RequestedDays: p.requestedDays,
    Reason: p.reason?.trim() || null,
  };
}

function ensureVoid(res: ApiResponse<unknown>): void {
  if (res.succeeded) {
    return;
  }
  throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
}

@Injectable({ providedIn: 'root' })
export class LeaveRequestsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/leave-requests';

  listPaged(query: LeaveRequestsListQuery): Observable<PagedResult<LeaveRequestListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize))
      .set('BranchPublicId', query.branchPublicId);
    if (query.status) {
      params = params.set('Status', String(query.status));
    }
    if (query.fromDate?.trim()) {
      params = params.set('FromDate', query.fromDate);
    }
    if (query.toDate?.trim()) {
      params = params.set('ToDate', query.toDate);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedLeaveRequestResult(raw)),
    );
  }

  /** Approved leave requests in a date range (for attendance merge). */
  fetchAllApprovedInRange(
    branchPublicId: string,
    fromDate: string,
    toDate: string,
    pageSize = 200,
    maxRecords = 5000,
  ): Observable<LeaveRequestListItemDto[]> {
    return new Observable((subscriber) => {
      const all: LeaveRequestListItemDto[] = [];
      let page = 1;

      const loadNext = () => {
        this.listPaged({
          pageNumber: page,
          pageSize,
          branchPublicId,
          status: 2,
          fromDate,
          toDate,
        }).subscribe({
          next: (result) => {
            all.push(...result.items);
            if (all.length >= maxRecords) {
              subscriber.next(all.slice(0, maxRecords));
              subscriber.complete();
              return;
            }
            if (page < result.totalPages) {
              page += 1;
              loadNext();
            } else {
              subscriber.next(all);
              subscriber.complete();
            }
          },
          error: (err) => subscriber.error(err),
        });
      };

      loadNext();
    });
  }

  getByPublicId(publicId: string): Observable<LeaveRequestDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeLeaveRequestDetail(raw)));
  }

  getBalanceSummary(
    employeePublicId: string,
    leaveTypePublicId: string,
    requestedDays: number,
  ): Observable<LeaveRequestBalanceSummaryDto | null> {
    const params = new HttpParams()
      .set('EmployeePublicId', employeePublicId)
      .set('LeaveTypePublicId', leaveTypePublicId)
      .set('RequestedDays', String(requestedDays));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/balance-summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeLeaveRequestBalanceSummary(raw)),
    );
  }

  create(body: LeaveRequestCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedLeaveRequestPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing leave request id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: LeaveRequestUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map(ensureVoid));
  }

  approve(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/approve`, {})
      .pipe(map(ensureVoid));
  }

  /** Backfill attendance rows for an already-approved leave request. */
  syncAttendance(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/sync-attendance`, {})
      .pipe(map(ensureVoid));
  }

  reject(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/reject`, {})
      .pipe(map(ensureVoid));
  }

  cancel(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/cancel`, {})
      .pipe(map(ensureVoid));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(ensureVoid));
  }

  listAttachments(publicId: string): Observable<LeaveRequestAttachmentDto[]> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`).pipe(
      map((res) => extractApiList(res)),
      map((raw) => normalizeLeaveRequestAttachmentList(raw)),
    );
  }

  uploadAttachment(publicId: string, file: File, displayName?: string | null): Observable<LeaveRequestAttachmentDto> {
    const form = new FormData();
    form.append('File', file);
    if (displayName?.trim()) {
      form.append('DisplayName', displayName.trim());
    }
    return this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/attachments`, form).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeLeaveRequestAttachment(raw)),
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
