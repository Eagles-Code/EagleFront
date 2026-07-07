import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ActivitiesCalendarQuery,
  ActivitiesListQuery,
  CrmActivityListItemDto,
  ScheduleActivityPayload,
} from './crm-activity.model';
import {
  extractCreatedPublicId,
  normalizeActivityList,
  normalizeCrmActivityListItem,
  normalizePagedActivityResult,
} from './crm-activities-dto-normalize';

@Injectable({ providedIn: 'root' })
export class CrmActivitiesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/activities';

  listPaged(query: ActivitiesListQuery): Observable<PagedResult<CrmActivityListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.leadPublicId?.trim()) {
      params = params.set('LeadPublicId', query.leadPublicId.trim());
    }
    if (query.opportunityPublicId?.trim()) {
      params = params.set('OpportunityPublicId', query.opportunityPublicId.trim());
    }
    if (query.activityType != null) {
      params = params.set('ActivityType', String(query.activityType));
    }
    if (query.isCompleted != null) {
      params = params.set('IsCompleted', String(query.isCompleted));
    }
    if (query.assignedToEmployeePublicId?.trim()) {
      params = params.set('AssignedToEmployeePublicId', query.assignedToEmployeePublicId.trim());
    }
    if (query.dueFromUtc?.trim()) {
      params = params.set('DueFromUtc', query.dueFromUtc.trim());
    }
    if (query.dueToUtc?.trim()) {
      params = params.set('DueToUtc', query.dueToUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedActivityResult(raw)),
    );
  }

  listCalendar(query: ActivitiesCalendarQuery): Observable<CrmActivityListItemDto[]> {
    let params = new HttpParams()
      .set('FromUtc', query.fromUtc)
      .set('ToUtc', query.toUtc);
    if (query.leadPublicId?.trim()) {
      params = params.set('LeadPublicId', query.leadPublicId.trim());
    }
    if (query.opportunityPublicId?.trim()) {
      params = params.set('OpportunityPublicId', query.opportunityPublicId.trim());
    }
    if (query.assignedToEmployeePublicId?.trim()) {
      params = params.set('AssignedToEmployeePublicId', query.assignedToEmployeePublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/calendar`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeActivityList(raw)),
    );
  }

  listUpcoming(limit = 10, assignedToEmployeePublicId?: string | null): Observable<CrmActivityListItemDto[]> {
    let params = new HttpParams().set('Limit', String(limit));
    if (assignedToEmployeePublicId?.trim()) {
      params = params.set('AssignedToEmployeePublicId', assignedToEmployeePublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/upcoming`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeActivityList(raw)),
    );
  }

  schedule(payload: ScheduleActivityPayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/schedule`, {
        LeadPublicId: payload.leadPublicId ?? null,
        OpportunityPublicId: payload.opportunityPublicId ?? null,
        ActivityType: payload.activityType,
        Subject: payload.subject,
        DueDate: payload.dueDate ?? null,
        Priority: payload.priority,
        AssignedToEmployeePublicId: payload.assignedToEmployeePublicId ?? null,
        Notes: payload.notes ?? null,
        ReminderDate: payload.reminderDate ?? null,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing activity id in response', null, null);
          }
          return id;
        }),
      );
  }

  complete(publicId: string, outcome?: string | null, completedDate?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/complete`, {
        Outcome: outcome ?? null,
        CompletedDate: completedDate ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  assign(publicId: string, assignedToEmployeePublicId: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/assign`, {
        AssignedToEmployeePublicId: assignedToEmployeePublicId,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  reschedule(
    publicId: string,
    dueDate?: string | null,
    reminderDate?: string | null,
  ): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/reschedule`, {
        DueDate: dueDate ?? null,
        ReminderDate: reminderDate ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
