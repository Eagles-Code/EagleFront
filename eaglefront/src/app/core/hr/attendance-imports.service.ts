import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  AttendanceImportBatchDetailDto,
  AttendanceImportBatchListItemDto,
  AttendanceImportsListQuery,
  UpdateAttendanceImportLinePayload,
  ZktAttendanceReadMethodDto,
  ZktAttendanceReadMode,
} from '../models/attendance-import.model';
import {
  extractCreatedGuid,
  normalizeAttendanceImportBatchDetail,
  normalizePagedImportBatches,
  normalizeZktReadMethods,
} from './attendance-import-dto-normalize';
import type { PagedResult } from '../models/api-response.model';

@Injectable({ providedIn: 'root' })
export class AttendanceImportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-imports';

  listPaged(query: AttendanceImportsListQuery): Observable<PagedResult<AttendanceImportBatchListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize))
      .set('branchPublicId', query.branchPublicId);
    if (query.status != null) {
      params = params.set('status', String(query.status));
    }
    const from = query.fromDate?.trim();
    if (from) {
      params = params.set('fromDate', from);
    }
    const to = query.toDate?.trim();
    if (to) {
      params = params.set('toDate', to);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedImportBatches(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<AttendanceImportBatchDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeAttendanceImportBatchDetail(raw)));
  }

  uploadExcel(
    branchPublicId: string,
    fromDate: string,
    toDate: string,
    file: File,
  ): Observable<string> {
    const form = new FormData();
    form.append('BranchPublicId', branchPublicId);
    form.append('FromDate', fromDate);
    form.append('ToDate', toDate);
    form.append('File', file, file.name);
    return this.http.post<ApiResponse<unknown>>(`${this.base}/upload`, form).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedGuid(raw);
        if (!id) {
          throw new ApiBusinessError('Missing import batch id in response', null, null);
        }
        return id;
      }),
    );
  }

  probePullOptions(
    devicePublicId: string,
    fromDate: string,
    toDate: string,
  ): Observable<ZktAttendanceReadMethodDto[]> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/pull-options`, {
        devicePublicId,
        fromDate,
        toDate,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeZktReadMethods(raw)));
  }

  pullFromDevice(
    devicePublicId: string,
    fromDate: string,
    toDate: string,
    readMode: ZktAttendanceReadMode = 'auto',
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/pull`, {
        devicePublicId,
        fromDate,
        toDate,
        readMode,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedGuid(raw);
          if (!id) {
            throw new ApiBusinessError('Missing import batch id in response', null, null);
          }
          return id;
        }),
      );
  }

  updateLine(
    batchPublicId: string,
    linePublicId: string,
    body: UpdateAttendanceImportLinePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(batchPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
        {
          EmployeePublicId: body.employeePublicId ?? null,
          CheckInAt: body.checkInAt ?? null,
          CheckOutAt: body.checkOutAt ?? null,
          ProposedStatus: body.proposedStatus ?? null,
          Skip: body.skip ?? null,
          OverwriteOnPost: body.overwriteOnPost ?? null,
        },
      )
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

  post(batchPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(batchPublicId)}/post`, {})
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

  cancel(batchPublicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(batchPublicId)}/cancel`, {})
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
}
