import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse, extractApiList } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectChangeRequestCreatePayload,
  ProjectChangeRequestDetailDto,
  ProjectChangeRequestListItemDto,
  ProjectChangeRequestUpdatePayload,
  ProjectChangeRequestsListQuery,
} from '../models/project.model';
import {
  normalizeProjectChangeRequestDetail,
  normalizeProjectChangeRequestList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toBody(p: ProjectChangeRequestCreatePayload | ProjectChangeRequestUpdatePayload): Record<string, unknown> {
  return {
    Title: p.title,
    Description: p.description?.trim() || null,
    FinancialImpact: p.financialImpact ?? null,
    ScheduleImpactDays: p.scheduleImpactDays ?? null,
    RiskImpact: p.riskImpact?.trim() || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectChangeRequestsService {
  private readonly http = inject(HttpClient);

  list(
    projectPublicId: string,
    query: ProjectChangeRequestsListQuery = {},
  ): Observable<ProjectChangeRequestListItemDto[]> {
    let params = new HttpParams();
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/change-requests`, { params })
      .pipe(map((res) => normalizeProjectChangeRequestList(extractApiList(res))));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectChangeRequestDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectChangeRequestDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectChangeRequestCreatePayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/change-requests`, toBody(body))
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  update(projectPublicId: string, publicId: string, body: ProjectChangeRequestUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}`,
        toBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  submit(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}/submit`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  approve(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}/approve`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  reject(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/change-requests/${encodeURIComponent(publicId)}/reject`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
