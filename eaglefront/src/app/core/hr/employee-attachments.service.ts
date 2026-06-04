import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type { EmployeeAttachmentDto } from '../models/employee-attachment.model';
import { normalizeEmployeeAttachment, normalizeEmployeeAttachmentList } from './employee-attachment-dto-normalize';

@Injectable({ providedIn: 'root' })
export class EmployeeAttachmentsService {
  private readonly http = inject(HttpClient);

  private path(employeePublicId: string): string {
    return `hr/employees/${encodeURIComponent(employeePublicId)}/attachments`;
  }

  list(employeePublicId: string): Observable<EmployeeAttachmentDto[]> {
    return this.http.get<ApiResponse<unknown>>(this.path(employeePublicId)).pipe(
      map((res) => {
        const raw = unwrapApiResponse(res);
        if (Array.isArray(raw)) {
          return normalizeEmployeeAttachmentList(raw);
        }
        return normalizeEmployeeAttachmentList(extractApiList(res));
      }),
    );
  }

  get(employeePublicId: string, attachmentPublicId: string): Observable<EmployeeAttachmentDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.path(employeePublicId)}/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeEmployeeAttachment(raw)));
  }

  upload(employeePublicId: string, file: File, displayName?: string | null): Observable<EmployeeAttachmentDto> {
    const form = new FormData();
    form.append('file', file, file.name);
    if (displayName?.trim()) {
      form.append('displayName', displayName.trim());
    }
    return this.http.post<ApiResponse<unknown>>(this.path(employeePublicId), form).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeEmployeeAttachment(raw)),
    );
  }

  download(employeePublicId: string, attachmentPublicId: string): Observable<Blob> {
    return this.http.get(
      `${this.path(employeePublicId)}/${encodeURIComponent(attachmentPublicId)}/download`,
      { responseType: 'blob' },
    );
  }

  delete(employeePublicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${this.path(employeePublicId)}/${encodeURIComponent(attachmentPublicId)}`,
      )
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }
}
