import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectWorkItemCreatePayload,
  ProjectWorkItemDetailDto,
  ProjectWorkItemTreeNodeDto,
  ProjectWorkItemUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectWorkItemDetail,
  normalizeProjectWorkItemTreeList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectWorkItemCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    ParentWorkItemPublicId: p.parentWorkItemPublicId?.trim() || null,
    WorkItemType: p.workItemType,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    SortOrder: p.sortOrder,
  };
}

function toUpdateBody(p: ProjectWorkItemUpdatePayload): Record<string, unknown> {
  return {
    WorkItemType: p.workItemType,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    SortOrder: p.sortOrder,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectWorkItemsService {
  private readonly http = inject(HttpClient);

  listTree(projectPublicId: string): Observable<ProjectWorkItemTreeNodeDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/work-items`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectWorkItemTreeList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectWorkItemDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/work-items/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectWorkItemDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectWorkItemCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/work-items`, toCreateBody(projectPublicId, body))
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing work item id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectWorkItemUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/work-items/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/work-items/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
