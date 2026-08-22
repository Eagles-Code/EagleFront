import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { ProjectTemplateListItemDto, ProjectTemplatesListQuery } from '../models/project.model';
import { normalizePagedProjectTemplateResult } from './project-dto-normalize';

export type { ProjectTemplateListItemDto, ProjectTemplatesListQuery };

@Injectable({ providedIn: 'root' })
export class ProjectTemplatesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'projects/templates';

  listPaged(query: ProjectTemplatesListQuery): Observable<PagedResult<ProjectTemplateListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.isActive !== undefined && query.isActive !== null) {
      params = params.set('IsActive', String(query.isActive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedProjectTemplateResult(raw)),
    );
  }
}
