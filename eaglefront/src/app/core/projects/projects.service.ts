import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ProjectCreatePayload,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectSummaryDto,
  ProjectUpdatePayload,
  ProjectsListQuery,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizePagedProjectResult,
  normalizeProjectDetail,
  normalizeProjectSummary,
} from './project-dto-normalize';

function toCreateBody(p: ProjectCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    BranchPublicId: p.branchPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    ClientPartnerPublicId: p.clientPartnerPublicId,
    ProjectManagerEmployeePublicId: p.projectManagerEmployeePublicId,
    ParentCostCenterPublicId: p.parentCostCenterPublicId?.trim() || null,
    CostCenterAnnualBudget: p.costCenterAnnualBudget ?? null,
    ProjectTemplatePublicId: p.projectTemplatePublicId?.trim() || null,
    BillingMethod: p.billingMethod,
    ContractValue: p.contractValue,
    CurrencyPublicId: p.currencyPublicId,
    PlannedStartDate: p.plannedStartDate || null,
    PlannedEndDate: p.plannedEndDate || null,
    ApplyTemplate: p.applyTemplate ?? false,
  };
  return body;
}

function toUpdateBody(p: ProjectUpdatePayload): Record<string, unknown> {
  return {
    PublicId: p.publicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Description: p.description?.trim() || null,
    ClientPartnerPublicId: p.clientPartnerPublicId,
    ProjectManagerEmployeePublicId: p.projectManagerEmployeePublicId,
    ProjectTemplatePublicId: p.projectTemplatePublicId?.trim() || null,
    BillingMethod: p.billingMethod,
    ContractValue: p.contractValue,
    CurrencyPublicId: p.currencyPublicId,
    PlannedStartDate: p.plannedStartDate || null,
    PlannedEndDate: p.plannedEndDate || null,
    ActualStartDate: p.actualStartDate || null,
    ActualEndDate: p.actualEndDate || null,
    CompletionPercentage: p.completionPercentage,
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'projects/projects';

  listPaged(query: ProjectsListQuery): Observable<PagedResult<ProjectListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    const branchId = query.branchPublicId?.trim();
    if (branchId) {
      params = params.set('BranchPublicId', branchId);
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedProjectResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ProjectDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDetail(raw)));
  }

  getSummary(publicId: string): Observable<ProjectSummaryDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/summary`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectSummary(raw)));
  }

  create(body: ProjectCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedProjectPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing project id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ProjectUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }
}
