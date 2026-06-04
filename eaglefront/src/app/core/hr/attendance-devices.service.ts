import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  AttendanceDeviceCreatePayload,
  AttendanceDeviceListItemDto,
  AttendanceDevicesListQuery,
  AttendanceDeviceUpdatePayload,
} from '../models/attendance-import.model';
import {
  extractCreatedGuid,
  normalizePagedDevices,
} from './attendance-import-dto-normalize';

@Injectable({ providedIn: 'root' })
export class AttendanceDevicesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/attendance-devices';

  listPaged(query: AttendanceDevicesListQuery): Observable<PagedResult<AttendanceDeviceListItemDto>> {
    const params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize))
      .set('branchPublicId', query.branchPublicId);
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedDevices(raw)),
    );
  }

  create(body: AttendanceDeviceCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(this.base, {
        BranchPublicId: body.branchPublicId,
        Name: body.name,
        IpAddress: body.ipAddress,
        Port: body.port,
        CommKey: body.commKey,
        IsActive: body.isActive,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedGuid(raw);
          if (!id) {
            throw new ApiBusinessError('Missing device id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(publicId: string, body: AttendanceDeviceUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        BranchPublicId: body.branchPublicId,
        Name: body.name,
        IpAddress: body.ipAddress,
        Port: body.port,
        CommKey: body.commKey,
        IsActive: body.isActive,
      })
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

  testConnection(publicId: string): Observable<boolean> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/test-connection`, {})
      .pipe(map(unwrapApiResponse), map((raw) => raw === true || raw === 'true'));
  }
}
