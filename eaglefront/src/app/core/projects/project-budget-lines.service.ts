import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectBudgetLineCreatePayload,
  ProjectBudgetLineDetailDto,
  ProjectBudgetLineListItemDto,
  ProjectBudgetLineUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectBudgetLineDetail,
  normalizeProjectBudgetLineList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectBudgetLineCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    CostCategoryPublicId: p.costCategoryPublicId,
    Description: p.description?.trim() || null,
    PlannedAmount: p.plannedAmount,
  };
}

function toUpdateBody(p: ProjectBudgetLineUpdatePayload): Record<string, unknown> {
  return {
    Description: p.description?.trim() || null,
    PlannedAmount: p.plannedAmount,
    ActualAmount: p.actualAmount,
    CommittedAmount: p.committedAmount,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectBudgetLinesService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string): Observable<ProjectBudgetLineListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/budget-lines`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectBudgetLineList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectBudgetLineDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/budget-lines/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectBudgetLineDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectBudgetLineCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/budget-lines`,
        toCreateBody(projectPublicId, body),
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing budget line id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectBudgetLineUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/budget-lines/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/budget-lines/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
