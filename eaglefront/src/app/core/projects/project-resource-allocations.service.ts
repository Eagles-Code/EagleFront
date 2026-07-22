import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectResourceAllocationCreatePayload,
  ProjectResourceAllocationDetailDto,
  ProjectResourceAllocationListItemDto,
  ProjectResourceAllocationUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectResourceAllocationDetail,
  normalizeProjectResourceAllocationList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(
  projectPublicId: string,
  p: ProjectResourceAllocationCreatePayload,
): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    ResourceType: p.resourceType,
    EmployeePublicId: p.employeePublicId?.trim() || null,
    FixedAssetPublicId: p.fixedAssetPublicId?.trim() || null,
    ResourceName: p.resourceName?.trim() || null,
    AllocationPercentage: p.allocationPercentage,
    Capacity: p.capacity ?? null,
    StartDate: p.startDate,
    EndDate: p.endDate || null,
  };
}

function toUpdateBody(p: ProjectResourceAllocationUpdatePayload): Record<string, unknown> {
  return {
    ResourceType: p.resourceType,
    EmployeePublicId: p.employeePublicId?.trim() || null,
    FixedAssetPublicId: p.fixedAssetPublicId?.trim() || null,
    ResourceName: p.resourceName?.trim() || null,
    AllocationPercentage: p.allocationPercentage,
    Capacity: p.capacity ?? null,
    StartDate: p.startDate,
    EndDate: p.endDate || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectResourceAllocationsService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string): Observable<ProjectResourceAllocationListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/resource-allocations`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectResourceAllocationList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectResourceAllocationDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/resource-allocations/${encodeURIComponent(publicId)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectResourceAllocationDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectResourceAllocationCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/resource-allocations`,
        toCreateBody(projectPublicId, body),
      )
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing resource allocation id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(
    projectPublicId: string,
    publicId: string,
    body: ProjectResourceAllocationUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/resource-allocations/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/resource-allocations/${encodeURIComponent(publicId)}`,
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
