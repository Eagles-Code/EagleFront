import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectRiskCreatePayload,
  ProjectRiskDetailDto,
  ProjectRiskListItemDto,
  ProjectRiskUpdatePayload,
  ProjectRisksListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectRiskDetail,
  normalizeProjectRiskList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectRiskCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    Title: p.title,
    Description: p.description?.trim() || null,
    Probability: p.probability,
    Impact: p.impact,
    OwnerEmployeePublicId: p.ownerEmployeePublicId?.trim() || null,
    Mitigation: p.mitigation?.trim() || null,
  };
}

function toUpdateBody(p: ProjectRiskUpdatePayload): Record<string, unknown> {
  return {
    Title: p.title,
    Description: p.description?.trim() || null,
    Probability: p.probability,
    Impact: p.impact,
    OwnerEmployeePublicId: p.ownerEmployeePublicId?.trim() || null,
    Mitigation: p.mitigation?.trim() || null,
    Status: p.status,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectRisksService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string, query: ProjectRisksListQuery = {}): Observable<ProjectRiskListItemDto[]> {
    let params = new HttpParams();
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/risks`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectRiskList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectRiskDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/risks/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectRiskDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectRiskCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/risks`, toCreateBody(projectPublicId, body))
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing risk id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectRiskUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/risks/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/risks/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
