import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectResourceCapacityPlanningDto,
  ProjectResourceCapacityPlanningQuery,
} from '../models/project.model';
import { normalizeProjectResourceCapacityPlanning } from './project-dto-normalize';

@Injectable({ providedIn: 'root' })
export class ProjectResourceCapacityPlanningService {
  private readonly http = inject(HttpClient);

  get(query: ProjectResourceCapacityPlanningQuery): Observable<ProjectResourceCapacityPlanningDto> {
    let params = new HttpParams().set('FromDate', query.fromDate).set('ToDate', query.toDate);
    const branchPublicId = query.branchPublicId?.trim();
    const departmentPublicId = query.departmentPublicId?.trim();
    const jobTitlePublicId = query.jobTitlePublicId?.trim();
    const search = query.search?.trim();
    if (branchPublicId) {
      params = params.set('BranchPublicId', branchPublicId);
    }
    if (departmentPublicId) {
      params = params.set('DepartmentPublicId', departmentPublicId);
    }
    if (jobTitlePublicId) {
      params = params.set('JobTitlePublicId', jobTitlePublicId);
    }
    if (search) {
      params = params.set('Search', search);
    }
    return this.http
      .get<ApiResponse<unknown>>('projects/resource-capacity-planning', { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectResourceCapacityPlanning(raw)));
  }
}
