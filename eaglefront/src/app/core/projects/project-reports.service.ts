import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { ProjectReportDto } from '../models/project-report.model';
import { normalizeProjectReport } from './project-dto-normalize';

export const PROJECT_REPORT_TYPES = [
  'overview',
  'wbs',
  'budget-bva',
  'tasks',
  'timesheets',
] as const;

export type ProjectReportType = (typeof PROJECT_REPORT_TYPES)[number];

@Injectable({ providedIn: 'root' })
export class ProjectReportsService {
  private readonly http = inject(HttpClient);

  getReport(projectPublicId: string, reportType: ProjectReportType): Observable<ProjectReportDto> {
    return this.http
      .get<ApiResponse<unknown>>(
        `projects/${encodeURIComponent(projectPublicId)}/reports/${encodeURIComponent(reportType)}`,
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectReport(raw)));
  }
}
