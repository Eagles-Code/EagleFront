import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  AttendanceCreatePayload,
  AttendanceDetailDto,
  AttendanceListItemDto,
  AttendanceRecordsListQuery,
  AttendanceUpdatePayload,
} from '../models/attendance.model';
import {
  extractCreatedAttendancePublicId,
  normalizeAttendanceDetail,
  normalizePagedAttendanceResult,
} from './attendance-dto-normalize';

function toWriteBody(p: AttendanceCreatePayload | AttendanceUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    EmployeePublicId: p.employeePublicId,
    WorkDate: p.workDate,
    CheckInAt: p.checkInAt ?? null,
    CheckOutAt: p.checkOutAt ?? null,
    Status: p.status ?? 1,
    OvertimeHours: p.overtimeHours ?? null,
    Notes: p.notes?.trim() || null,
  };
  return body;
}

@Injectable({ providedIn: 'root' })
export class AttendanceRecordsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-records';

  listPaged(query: AttendanceRecordsListQuery): Observable<PagedResult<AttendanceListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const branchId = query.branchPublicId?.trim();
    if (branchId) {
      params = params.set('BranchPublicId', branchId);
    }
    const from = query.fromDate?.trim();
    if (from) {
      params = params.set('FromDate', from);
    }
    const to = query.toDate?.trim();
    if (to) {
      params = params.set('ToDate', to);
    }
    if (query.sortBy?.trim()) {
      params = params.set('SortBy', query.sortBy.trim());
    }
    if (query.descending) {
      params = params.set('Descending', 'true');
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedAttendanceResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<AttendanceDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeAttendanceDetail(raw)));
  }

  create(body: AttendanceCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toWriteBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedAttendancePublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing attendance record id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: AttendanceUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toWriteBody(body))
      .pipe(
        map((res) => {
          const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
          if (r.succeeded === true || r.Succeeded === true) {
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

  /** Fetches all pages in a date range (for reports). */
  fetchAllInRange(
    branchPublicId: string | null,
    fromDate: string,
    toDate: string,
    pageSize = 200,
    maxRecords = 5000,
  ): Observable<AttendanceListItemDto[]> {
    return new Observable((subscriber) => {
      const all: AttendanceListItemDto[] = [];
      let page = 1;

      const loadNext = () => {
        this.listPaged({
          pageNumber: page,
          pageSize,
          branchPublicId,
          fromDate,
          toDate,
          sortBy: 'workDate',
          descending: true,
        }).subscribe({
          next: (result) => {
            all.push(...result.items);
            if (all.length >= maxRecords) {
              subscriber.next(all.slice(-maxRecords));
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
}
