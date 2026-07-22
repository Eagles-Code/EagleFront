import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectSubcontractValuationCreatePayload,
  ProjectSubcontractValuationDetailDto,
  ProjectSubcontractValuationListItemDto,
  ProjectSubcontractValuationPostPayload,
  ProjectSubcontractValuationUpdatePayload,
  ProjectSubcontractValuationsListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectSubcontractValuationDetail,
  normalizeProjectSubcontractValuationList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(
  projectPublicId: string,
  p: ProjectSubcontractValuationCreatePayload,
): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    AgreementPublicId: p.agreementPublicId,
    ValuationDate: p.valuationDate,
    GrossAmount: p.grossAmount,
    RetentionAmount: p.retentionAmount,
    Description: p.description?.trim() || null,
  };
}

function toUpdateBody(p: ProjectSubcontractValuationUpdatePayload): Record<string, unknown> {
  return {
    ValuationDate: p.valuationDate,
    GrossAmount: p.grossAmount,
    RetentionAmount: p.retentionAmount,
    Description: p.description?.trim() || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectSubcontractValuationsService {
  private readonly http = inject(HttpClient);

  list(
    projectPublicId: string,
    query: ProjectSubcontractValuationsListQuery = {},
  ): Observable<ProjectSubcontractValuationListItemDto[]> {
    let params = new HttpParams();
    const agreementId = query.agreementPublicId?.trim();
    if (agreementId) {
      params = params.set('AgreementPublicId', agreementId);
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/subcontract-valuations`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectSubcontractValuationList(raw)));
  }

  getByPublicId(
    projectPublicId: string,
    publicId: string,
  ): Observable<ProjectSubcontractValuationDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations/${encodeURIComponent(publicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectSubcontractValuationDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectSubcontractValuationCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations`,
        toCreateBody(projectPublicId, body),
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing valuation id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(
    projectPublicId: string,
    publicId: string,
    body: ProjectSubcontractValuationUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations/${encodeURIComponent(publicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  approve(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations/${encodeURIComponent(publicId)}/approve`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  post(
    projectPublicId: string,
    publicId: string,
    body: ProjectSubcontractValuationPostPayload,
  ): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-valuations/${encodeURIComponent(publicId)}/post`,
        {
          ProjectPublicId: projectPublicId,
          PublicId: publicId,
          WarehousePublicId: body.warehousePublicId,
          ServiceProductPublicId: body.serviceProductPublicId,
          UnitPublicId: body.unitPublicId,
          InvoiceDate: body.invoiceDate,
          DueDate: body.dueDate ?? null,
        },
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => extractCreatedProjectPublicId(raw) || ''),
      );
  }
}
