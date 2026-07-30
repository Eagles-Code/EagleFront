import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectTimesheetCreatePayload,
  ProjectTimesheetApprovalQueueItemDto,
  ProjectTimesheetApprovalSummaryDto,
  ProjectTimesheetDetailDto,
  ProjectTimesheetListItemDto,
  ProjectTimesheetUpdatePayload,
  ProjectTimesheetsListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizeProjectTimesheetDetail,
  normalizeProjectTimesheetApprovalQueue,
  normalizeProjectTimesheetApprovalSummary,
  normalizeProjectTimesheetList,
} from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toCreateBody(projectPublicId: string, p: ProjectTimesheetCreatePayload): Record<string, unknown> {
  return {
    ProjectPublicId: projectPublicId,
    TaskPublicId: p.taskPublicId,
    EmployeePublicId: p.employeePublicId,
    Activity: p.activity?.trim() || null,
    WorkDate: p.workDate,
    Hours: p.hours,
    OvertimeHours: p.overtimeHours,
    CostRate: p.costRate,
    BillingRate: p.billingRate,
    IsBillable: p.isBillable,
    Comments: p.comments?.trim() || null,
  };
}

function toUpdateBody(p: ProjectTimesheetUpdatePayload): Record<string, unknown> {
  return {
    TaskPublicId: p.taskPublicId,
    Activity: p.activity?.trim() || null,
    WorkDate: p.workDate,
    Hours: p.hours,
    OvertimeHours: p.overtimeHours,
    CostRate: p.costRate,
    BillingRate: p.billingRate,
    IsBillable: p.isBillable,
    Comments: p.comments?.trim() || null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectTimesheetsService {
  private readonly http = inject(HttpClient);

  list(projectPublicId: string, query: ProjectTimesheetsListQuery = {}): Observable<ProjectTimesheetListItemDto[]> {
    let params = new HttpParams();
    if (query.approvalStatus !== undefined && query.approvalStatus !== null) {
      params = params.set('ApprovalStatus', String(query.approvalStatus));
    }
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTimesheetList(raw)));
  }

  getByPublicId(projectPublicId: string, publicId: string): Observable<ProjectTimesheetDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTimesheetDetail(raw)));
  }

  create(projectPublicId: string, body: ProjectTimesheetCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets`, toCreateBody(projectPublicId, body))
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing timesheet id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(projectPublicId: string, publicId: string, body: ProjectTimesheetUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(
        `${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}`,
        toUpdateBody(body),
      )
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  submit(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}/submit`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  approve(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}/approve`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  reject(projectPublicId: string, publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/timesheets/${encodeURIComponent(publicId)}/reject`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  approvalQueue(): Observable<ProjectTimesheetApprovalQueueItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>('projects/timesheet-approvals')
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTimesheetApprovalQueue(raw)));
  }

  approvalSummary(): Observable<ProjectTimesheetApprovalSummaryDto> {
    return this.http
      .get<ApiResponse<unknown>>('projects/timesheet-approvals/summary')
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectTimesheetApprovalSummary(raw)));
  }

  bulkProcess(timesheetPublicIds: string[], approve: boolean): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>('projects/timesheet-approvals/bulk', {
        TimesheetPublicIds: timesheetPublicIds,
        Approve: approve,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
