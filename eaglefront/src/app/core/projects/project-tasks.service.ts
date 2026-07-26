import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse, extractApiList } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectTaskCreatePayload,
  ProjectTaskDetailDto,
  ProjectTaskListItemDto,
  ProjectTaskUpdatePayload,
  ProjectTasksListQuery,
  MyProjectTaskListItemDto,
  MyProjectTasksListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectTaskDetail,
  normalizeProjectTaskList,
  normalizeMyProjectTaskList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectTaskCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    WorkItemPublicId: p.workItemPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    EstimatedHours: p.estimatedHours,
    EstimatedCost: p.estimatedCost,
    AssignedEmployeePublicId: p.assignedEmployeePublicId?.trim() || null,
    Priority: p.priority,
    StartDate: p.startDate || null,
    FinishDate: p.finishDate || null,
  };
}

function toUpdateBody(p: ProjectTaskUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    EstimatedHours: p.estimatedHours,
    ActualHours: p.actualHours,
    EstimatedCost: p.estimatedCost,
    ActualCost: p.actualCost,
    AssignedEmployeePublicId: p.assignedEmployeePublicId?.trim() || null,
    Priority: p.priority,
    Status: p.status,
    CompletionPercentage: p.completionPercentage,
    StartDate: p.startDate || null,
    FinishDate: p.finishDate || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectTasksService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string, query: ProjectTasksListQuery = {}): Observable<ProjectTaskListItemDto[]> {
    let params = new HttpParams();
    const workItemId = query.workItemPublicId?.trim();
    if (workItemId) {
      params = params.set('WorkItemPublicId', workItemId);
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/tasks`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTaskList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectTaskDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/tasks/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTaskDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectTaskCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/tasks`, toCreateBody(projectPublicId, body))
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing task id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectTaskUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/tasks/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/tasks/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  listMyTasks(query: MyProjectTasksListQuery = {}): Observable<MyProjectTaskListItemDto[]> {
    let params = new HttpParams();
    const search = query.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('status', String(query.status));
    }
    if (query.priority !== undefined && query.priority !== null) {
      params = params.set('priority', String(query.priority));
    }
    return this.http
      .get<ApiResponse<unknown>>('projects/projects/my-tasks', { params })
      .pipe(map((res) => normalizeMyProjectTaskList(extractApiList(res))));
  }
}
