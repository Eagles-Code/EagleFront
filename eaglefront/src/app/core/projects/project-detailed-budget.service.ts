import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  ProjectDetailedBudgetDto,
  ProjectDetailedBudgetSavePayload,
} from '../models/project.model';
import { normalizeProjectDetailedBudget } from './project-dto-normalize';

function projectBase(projectPublicId: string): string {
  return `projects/projects/${encodeURIComponent(projectPublicId)}`;
}

function toSaveBody(p: ProjectDetailedBudgetSavePayload): Record<string, unknown> {
  return {
    TargetProfitPercent: p.targetProfitPercent,
    ContingencyPercent: p.contingencyPercent,
    ExpectedStartDate: p.expectedStartDate?.trim() || null,
    LaborLines: p.laborLines.map((line, index) => ({
      PublicId: line.publicId || null,
      Description: line.description,
      HeadCount: line.headCount,
      DurationDays: line.durationDays,
      DailyCost: line.dailyCost,
      TotalAmount: line.totalAmount,
      SortOrder: line.sortOrder > 0 ? line.sortOrder : index + 1,
    })),
    MaterialLines: p.materialLines.map((line, index) => ({
      PublicId: line.publicId || null,
      Description: line.description,
      Unit: line.unit,
      Quantity: line.quantity,
      UnitPrice: line.unitPrice,
      TotalAmount: line.totalAmount,
      SortOrder: line.sortOrder > 0 ? line.sortOrder : index + 1,
    })),
    SubcontractLines: p.subcontractLines.map((line, index) => ({
      PublicId: line.publicId || null,
      ServiceType: line.serviceType,
      SupplierPartnerPublicId: line.supplierPartnerPublicId,
      ContractValue: line.contractValue,
      SortOrder: line.sortOrder > 0 ? line.sortOrder : index + 1,
    })),
    EquipmentLines: p.equipmentLines.map((line, index) => ({
      PublicId: line.publicId || null,
      Description: line.description,
      RentalDays: line.rentalDays,
      DailyRate: line.dailyRate,
      TotalAmount: line.totalAmount,
      SortOrder: line.sortOrder > 0 ? line.sortOrder : index + 1,
    })),
  };
}

@Injectable({ providedIn: 'root' })
export class ProjectDetailedBudgetService {
  private readonly http = inject(HttpClient);

  get(projectPublicId: string): Observable<ProjectDetailedBudgetDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/detailed-budget`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDetailedBudget(raw)));
  }

  saveDraft(
    projectPublicId: string,
    body: ProjectDetailedBudgetSavePayload,
  ): Observable<ProjectDetailedBudgetDto> {
    return this.http
      .put<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/detailed-budget`, toSaveBody(body))
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDetailedBudget(raw)));
  }

  approve(projectPublicId: string): Observable<ProjectDetailedBudgetDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${projectBase(projectPublicId)}/detailed-budget/approve`, {})
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectDetailedBudget(raw)));
  }
}
