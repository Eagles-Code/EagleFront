import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectSubcontractCreatePayload,
  ProjectSubcontractDetailDto,
  ProjectSubcontractListItemDto,
  ProjectSubcontractUpdatePayload,
} from '../models/project.model';
import {
  normalizeProjectSubcontractDetail,
  normalizeProjectSubcontractList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectSubcontractCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    SupplierPartnerPublicId: p.supplierPartnerPublicId,
    ContractValue: p.contractValue,
    RetentionPercentage: p.retentionPercentage,
    RetentionReleaseDate: p.retentionReleaseDate || null,
    Description: p.description?.trim() || null,
  };
}

function toUpdateBody(p: ProjectSubcontractUpdatePayload): Record<string, unknown> {
  return {
    SupplierPartnerPublicId: p.supplierPartnerPublicId,
    ContractValue: p.contractValue,
    RetentionPercentage: p.retentionPercentage,
    RetentionReleaseDate: p.retentionReleaseDate || null,
    Description: p.description?.trim() || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectSubcontractsService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string): Observable<ProjectSubcontractListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/subcontract-agreements`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectSubcontractList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectSubcontractDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-agreements/${encodeURIComponent(publicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectSubcontractDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectSubcontractCreatePayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-agreements`,
        toCreateBody(projectPublicId, body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  update(projectPublicId: string, publicId: string, body: ProjectSubcontractUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-agreements/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-agreements/${encodeURIComponent(publicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  activate(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/subcontract-agreements/${encodeURIComponent(publicId)}/activate`,
        {},
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
