import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectProgressClaimCreatePayload,
  ProjectProgressClaimDetailDto,
  ProjectProgressClaimLineCreatePayload,
  ProjectProgressClaimLineUpdatePayload,
  ProjectProgressClaimListItemDto,
  ProjectProgressClaimPostPayload,
  ProjectProgressClaimUpdatePayload,
  ProjectProgressClaimsListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectProgressClaimDetail,
  normalizeProjectProgressClaimList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toClaimBody(
  projectPublicId: string,
  p: ProjectProgressClaimCreatePayload | ProjectProgressClaimUpdatePayload,
): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    BillingMethod: p.billingMethod,
    ClaimDate: p.claimDate,
    ClaimAmount: p.claimAmount,
    ClaimPercentage: p.claimPercentage ?? null,
    Description: p.description?.trim() || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectProgressClaimsService {
  private readonly http = inject(HttpClient);

  list(
    projectPublicId: string,
    query: ProjectProgressClaimsListQuery = {},
  ): Observable<ProjectProgressClaimListItemDto[]> {
    let params = new HttpParams();
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/progress-claims`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectProgressClaimList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectProgressClaimDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectProgressClaimDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectProgressClaimCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims`,
        toClaimBody(projectPublicId, body),
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing progress claim id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectProgressClaimUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}`,
        toClaimBody(projectPublicId, body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  submit(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}/submit`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  approve(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}/approve`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  reject(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}/reject`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  post(projectPublicId: string, publicId: string, body: ProjectProgressClaimPostPayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(publicId)}/post`, {
        ProjectPublicId: projectPublicId,
        PublicId: publicId,
        ServiceProductPublicId: body.serviceProductPublicId,
        UnitPublicId: body.unitPublicId,
        RetentionAmount: body.retentionAmount,
        InvoiceDate: body.invoiceDate,
        DueDate: body.dueDate ?? null,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => extractCreatedProjectPublicId(raw) || ''),
      );
  }

  addLine(
    projectPublicId: string,
    claimPublicId: string,
    body: ProjectProgressClaimLineCreatePayload,
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(claimPublicId)}/lines`,
        {
          MilestonePublicId: body.milestonePublicId?.trim() || null,
          Description: body.description,
          Amount: body.amount,
          Percentage: body.percentage ?? null,
          SortOrder: body.sortOrder,
        },
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => extractCreatedProjectPublicId(raw) || ''),
      );
  }

  updateLine(
    projectPublicId: string,
    claimPublicId: string,
    linePublicId: string,
    body: ProjectProgressClaimLineUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(claimPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
        {
          Description: body.description,
          Amount: body.amount,
          Percentage: body.percentage ?? null,
          SortOrder: body.sortOrder,
        },
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  deleteLine(projectPublicId: string, claimPublicId: string, linePublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/progress-claims/${encodeURIComponent(claimPublicId)}/lines/${encodeURIComponent(linePublicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
