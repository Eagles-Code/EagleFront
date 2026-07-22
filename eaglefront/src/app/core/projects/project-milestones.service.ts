import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectMilestoneCreatePayload,
  ProjectMilestoneDetailDto,
  ProjectMilestoneListItemDto,
  ProjectMilestoneUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectMilestoneDetail,
  normalizeProjectMilestoneList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectMilestoneCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    MilestoneType: p.milestoneType,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    DueDate: p.dueDate || null,
    BillingPercentage: p.billingPercentage ?? null,
    BillingAmount: p.billingAmount ?? null,
    SortOrder: p.sortOrder,
  };
}

function toUpdateBody(p: ProjectMilestoneUpdatePayload): Record<string, unknown> {
  return {
    MilestoneType: p.milestoneType,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    DueDate: p.dueDate || null,
    BillingPercentage: p.billingPercentage ?? null,
    BillingAmount: p.billingAmount ?? null,
    SortOrder: p.sortOrder,
    IsCompleted: p.isCompleted,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectMilestonesService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string): Observable<ProjectMilestoneListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/milestones`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectMilestoneList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectMilestoneDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/milestones/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectMilestoneDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectMilestoneCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/milestones`, toCreateBody(projectPublicId, body))
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing milestone id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectMilestoneUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/milestones/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/milestones/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
