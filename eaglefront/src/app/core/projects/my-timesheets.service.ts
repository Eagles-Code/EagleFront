import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { MyProjectTimesheetWeekDto, MyProjectTimesheetsListQuery } from '../models/project.model';
import { normalizeMyProjectTimesheetWeek } from './project-dto-normalize';

@Injectable({ providedIn: 'root' })
export class MyTimesheetsService {
  private readonly http = inject(HttpClient);

  listWeek(query: MyProjectTimesheetsListQuery = {}): Observable<MyProjectTimesheetWeekDto> {
    let params = new HttpParams();
    if (query.weekStart?.trim()) {
      params = params.set('WeekStart', query.weekStart.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>('projects/projects/my-timesheets', { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeMyProjectTimesheetWeek(raw)));
  }
}
