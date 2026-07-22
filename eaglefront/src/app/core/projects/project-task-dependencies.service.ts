import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectTaskDependencyCreatePayload,
  ProjectTaskDependencyDetailDto,
  ProjectTaskDependencyListItemDto,
  ProjectTaskDependencyUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectTaskDependencyDetail,
  normalizeProjectTaskDependencyList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(
  projectPublicId: string,
  p: ProjectTaskDependencyCreatePayload,
): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    PredecessorTaskPublicId: p.predecessorTaskPublicId,
    SuccessorTaskPublicId: p.successorTaskPublicId,
    DependencyType: p.dependencyType,
    LeadLagDays: p.leadLagDays,
  };
}

function toUpdateBody(p: ProjectTaskDependencyUpdatePayload): Record<string, unknown> {
  return {
    DependencyType: p.dependencyType,
    LeadLagDays: p.leadLagDays,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectTaskDependenciesService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string): Observable<ProjectTaskDependencyListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/task-dependencies`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTaskDependencyList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectTaskDependencyDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/task-dependencies/${encodeURIComponent(publicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTaskDependencyDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectTaskDependencyCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/task-dependencies`,
        toCreateBody(projectPublicId, body),
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing task dependency id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(
    projectPublicId: string,
    publicId: string,
    body: ProjectTaskDependencyUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/task-dependencies/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/task-dependencies/${encodeURIComponent(publicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
