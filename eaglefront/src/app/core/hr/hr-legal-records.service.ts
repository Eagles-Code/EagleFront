import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  CreateLegalRecordPayload,
  EmployeeLegalContextDto,
  EndOfServicePreviewDto,
  LegalDashboardDto,
  LegalRecordAttachmentDto,
  LegalRecordDetailDto,
  LegalRecordListItemDto,
  UpdateLegalRecordPayload,
} from '../models/legal-record.model';
import {
  LegalRecordCategory,
  LegalRecordStatus,
  LeavingReasonType,
  PenaltyType,
  ViolationType,
  WarningLevel,
} from '../models/legal-record.model';

@Injectable({ providedIn: 'root' })
export class HrLegalRecordsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'hr/legal-records';

  dashboard(): Observable<LegalDashboardDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/dashboard`).pipe(map(unwrapApiResponse), map((r) => this.normalizeDashboard(r)));
  }

  list(
    pageNumber: number,
    pageSize: number,
    category?: LegalRecordCategory,
    status?: LegalRecordStatus,
    search?: string,
    employeePublicId?: string,
  ): Observable<PagedResult<LegalRecordListItemDto>> {
    let params = new HttpParams().set('PageNumber', String(pageNumber)).set('PageSize', String(pageSize));
    if (category != null) params = params.set('category', String(category));
    if (status != null) params = params.set('status', String(status));
    if (search?.trim()) params = params.set('Search', search.trim());
    if (employeePublicId) params = params.set('employeePublicId', employeePublicId);
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(map(unwrapApiResponse), map((r) => this.normalizePage(r)));
  }

  getByPublicId(publicId: string): Observable<LegalRecordDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((r) => this.normalizeDetail(r)));
  }

  create(payload: CreateLegalRecordPayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, payload).pipe(map(unwrapApiResponse), map((r) => String(r)));
  }

  update(publicId: string, payload: UpdateLegalRecordPayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, payload).pipe(map(() => undefined));
  }

  submit(publicId: string): Observable<void> {
    return this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/submit`, {}).pipe(map(() => undefined));
  }

  approve(publicId: string): Observable<void> {
    return this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/approve`, {}).pipe(map(() => undefined));
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(map(() => undefined));
  }

  employeeContext(employeePublicId: string): Observable<EmployeeLegalContextDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/employees/${encodeURIComponent(employeePublicId)}/context`)
      .pipe(map(unwrapApiResponse), map((r) => this.normalizeEmployeeContext(r)));
  }

  previewEndOfService(employeePublicId: string, leavingReason: LeavingReasonType, endOfServiceDate: string): Observable<EndOfServicePreviewDto> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/end-of-service/preview`, { employeePublicId, leavingReason, endOfServiceDate })
      .pipe(map(unwrapApiResponse), map((r) => this.normalizeEosPreview(r)));
  }

  listAttachments(legalRecordPublicId: string): Observable<LegalRecordAttachmentDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(legalRecordPublicId)}/attachments`)
      .pipe(map(unwrapApiResponse), map((r) => (Array.isArray(r) ? r : []).map((x) => this.normalizeAttachment(x))));
  }

  uploadAttachment(legalRecordPublicId: string, file: File): Observable<LegalRecordAttachmentDto> {
    const form = new FormData();
    form.append('file', file);
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(legalRecordPublicId)}/attachments`, form)
      .pipe(map(unwrapApiResponse), map((r) => this.normalizeAttachment(r)));
  }

  deleteAttachment(legalRecordPublicId: string, attachmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(legalRecordPublicId)}/attachments/${encodeURIComponent(attachmentPublicId)}`)
      .pipe(map(() => undefined));
  }

  private normalizeDashboard(raw: unknown): LegalDashboardDto {
    const o = raw as Record<string, unknown>;
    return {
      totalViolations: num(o, 'totalViolations', 'TotalViolations'),
      ongoingInvestigations: num(o, 'ongoingInvestigations', 'OngoingInvestigations'),
      activeWarnings: num(o, 'activeWarnings', 'ActiveWarnings'),
      recentRecords: arr(o, 'recentRecords', 'RecentRecords').map((r) => this.normalizeListItem(r)),
      recentActivities: arr(o, 'recentActivities', 'RecentActivities').map((r) => {
        const x = r as Record<string, unknown>;
        return {
          publicId: str(x, 'publicId', 'PublicId'),
          recordNo: str(x, 'recordNo', 'RecordNo'),
          category: num(x, 'category', 'Category') as LegalRecordCategory,
          status: num(x, 'status', 'Status') as LegalRecordStatus,
          actionDate: str(x, 'actionDate', 'ActionDate'),
          updatedAt: str(x, 'updatedAt', 'UpdatedAt'),
          summary: str(x, 'summary', 'Summary'),
        };
      }),
    };
  }

  private normalizePage(raw: unknown): PagedResult<LegalRecordListItemDto> {
    const o = raw as Record<string, unknown>;
    const items = arr(o, 'items', 'Items').map((r) => this.normalizeListItem(r));
    const totalCount = num(o, 'totalCount', 'TotalCount');
    const pageSize = num(o, 'pageSize', 'PageSize') || 10;
    return {
      items,
      totalCount,
      pageNumber: num(o, 'pageNumber', 'PageNumber') || 1,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  }

  private normalizeListItem(raw: unknown): LegalRecordListItemDto {
    const x = raw as Record<string, unknown>;
    return {
      publicId: str(x, 'publicId', 'PublicId'),
      recordNo: str(x, 'recordNo', 'RecordNo'),
      employeePublicId: str(x, 'employeePublicId', 'EmployeePublicId'),
      employeeCode: str(x, 'employeeCode', 'EmployeeCode'),
      employeeNameAr: str(x, 'employeeNameAr', 'EmployeeNameAr'),
      employeeNameEn: str(x, 'employeeNameEn', 'EmployeeNameEn'),
      departmentAr: optStr(x, 'departmentAr', 'DepartmentAr'),
      departmentEn: optStr(x, 'departmentEn', 'DepartmentEn'),
      jobTitleAr: optStr(x, 'jobTitleAr', 'JobTitleAr'),
      jobTitleEn: optStr(x, 'jobTitleEn', 'JobTitleEn'),
      category: num(x, 'category', 'Category') as LegalRecordCategory,
      status: num(x, 'status', 'Status') as LegalRecordStatus,
      actionType: optNum(x, 'actionType', 'ActionType') as PenaltyType | undefined,
      violationType: optNum(x, 'violationType', 'ViolationType') as ViolationType | undefined,
      actionDate: str(x, 'actionDate', 'ActionDate'),
      reason: str(x, 'reason', 'Reason'),
      decidedPenaltySummary: optStr(x, 'decidedPenaltySummary', 'DecidedPenaltySummary'),
    };
  }

  private normalizeDetail(raw: unknown): LegalRecordDetailDto {
    const base = this.normalizeListItem(raw);
    const x = raw as Record<string, unknown>;
    return {
      ...base,
      description: optStr(x, 'description', 'Description'),
      deductionAmount: optNum(x, 'deductionAmount', 'DeductionAmount'),
      suspensionDays: optNum(x, 'suspensionDays', 'SuspensionDays'),
      linkedRecordPublicId: optStr(x, 'linkedRecordPublicId', 'LinkedRecordPublicId'),
      investigationNo: optStr(x, 'investigationNo', 'InvestigationNo'),
      incidentTime: optStr(x, 'incidentTime', 'IncidentTime'),
      witnesses: arr(x, 'witnesses', 'Witnesses').map((w) => String(w)),
      warningLevel: optNum(x, 'warningLevel', 'WarningLevel') as WarningLevel | undefined,
      letterText: optStr(x, 'letterText', 'LetterText'),
      notificationMethods: arr(x, 'notificationMethods', 'NotificationMethods').map((w) => String(w)),
      legalBasis: optStr(x, 'legalBasis', 'LegalBasis'),
      signatoryName: optStr(x, 'signatoryName', 'SignatoryName'),
      activationDate: optStr(x, 'activationDate', 'ActivationDate'),
      leavingReason: optNum(x, 'leavingReason', 'LeavingReason') as LeavingReasonType | undefined,
      endOfServiceDate: optStr(x, 'endOfServiceDate', 'EndOfServiceDate'),
      serviceYears: optNum(x, 'serviceYears', 'ServiceYears'),
      serviceMonths: optNum(x, 'serviceMonths', 'ServiceMonths'),
      serviceDays: optNum(x, 'serviceDays', 'ServiceDays'),
      lineItems: arr(x, 'lineItems', 'LineItems').map((li) => {
        const item = li as Record<string, unknown>;
        return {
          descriptionAr: str(item, 'descriptionAr', 'DescriptionAr'),
          descriptionEn: str(item, 'descriptionEn', 'DescriptionEn'),
          amount: num(item, 'amount', 'Amount'),
          isDeduction: Boolean(item['isDeduction'] ?? item['IsDeduction']),
        };
      }),
      totalEntitlements: optNum(x, 'totalEntitlements', 'TotalEntitlements'),
      totalDeductions: optNum(x, 'totalDeductions', 'TotalDeductions'),
      netAmount: optNum(x, 'netAmount', 'NetAmount'),
      basicSalary: num(x, 'basicSalary', 'BasicSalary'),
      workflowStepsJson: optStr(x, 'workflowStepsJson', 'WorkflowStepsJson'),
    };
  }

  private normalizeEmployeeContext(raw: unknown): EmployeeLegalContextDto {
    const x = raw as Record<string, unknown>;
    return {
      employeePublicId: str(x, 'employeePublicId', 'EmployeePublicId'),
      employeeCode: str(x, 'employeeCode', 'EmployeeCode'),
      fullNameAr: str(x, 'fullNameAr', 'FullNameAr'),
      fullNameEn: str(x, 'fullNameEn', 'FullNameEn'),
      jobTitleAr: optStr(x, 'jobTitleAr', 'JobTitleAr'),
      jobTitleEn: optStr(x, 'jobTitleEn', 'JobTitleEn'),
      departmentAr: optStr(x, 'departmentAr', 'DepartmentAr'),
      departmentEn: optStr(x, 'departmentEn', 'DepartmentEn'),
      basicSalary: num(x, 'basicSalary', 'BasicSalary'),
      hireDate: str(x, 'hireDate', 'HireDate'),
      yearsOfService: num(x, 'yearsOfService', 'YearsOfService'),
      totalWarnings: num(x, 'totalWarnings', 'TotalWarnings'),
      absenceDays: num(x, 'absenceDays', 'AbsenceDays'),
      previousWarnings: arr(x, 'previousWarnings', 'PreviousWarnings').map((pw) => {
        const p = pw as Record<string, unknown>;
        return {
          publicId: str(p, 'publicId', 'PublicId'),
          recordNo: str(p, 'recordNo', 'RecordNo'),
          actionDate: str(p, 'actionDate', 'ActionDate'),
          summary: str(p, 'summary', 'Summary'),
          warningLevel: optNum(p, 'warningLevel', 'WarningLevel') as WarningLevel | undefined,
        };
      }),
    };
  }

  private normalizeEosPreview(raw: unknown): EndOfServicePreviewDto {
    const x = raw as Record<string, unknown>;
    return {
      employeePublicId: str(x, 'employeePublicId', 'EmployeePublicId'),
      employeeNameAr: str(x, 'employeeNameAr', 'EmployeeNameAr'),
      employeeNameEn: str(x, 'employeeNameEn', 'EmployeeNameEn'),
      basicSalary: num(x, 'basicSalary', 'BasicSalary'),
      leavingReason: num(x, 'leavingReason', 'LeavingReason') as LeavingReasonType,
      endOfServiceDate: str(x, 'endOfServiceDate', 'EndOfServiceDate'),
      serviceYears: num(x, 'serviceYears', 'ServiceYears'),
      serviceMonths: num(x, 'serviceMonths', 'ServiceMonths'),
      serviceDays: num(x, 'serviceDays', 'ServiceDays'),
      lineItems: arr(x, 'lineItems', 'LineItems').map((li) => {
        const item = li as Record<string, unknown>;
        return {
          descriptionAr: str(item, 'descriptionAr', 'DescriptionAr'),
          descriptionEn: str(item, 'descriptionEn', 'DescriptionEn'),
          amount: num(item, 'amount', 'Amount'),
          isDeduction: Boolean(item['isDeduction'] ?? item['IsDeduction']),
        };
      }),
      totalEntitlements: num(x, 'totalEntitlements', 'TotalEntitlements'),
      totalDeductions: num(x, 'totalDeductions', 'TotalDeductions'),
      netAmount: num(x, 'netAmount', 'NetAmount'),
    };
  }

  private normalizeAttachment(raw: unknown): LegalRecordAttachmentDto {
    const x = raw as Record<string, unknown>;
    return {
      publicId: str(x, 'publicId', 'PublicId'),
      legalRecordPublicId: str(x, 'legalRecordPublicId', 'LegalRecordPublicId'),
      fileName: str(x, 'fileName', 'FileName'),
      fileSize: num(x, 'fileSize', 'FileSize'),
      uploadedAt: str(x, 'uploadedAt', 'UploadedAt'),
    };
  }
}

function str(o: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    if (o[k] != null) return String(o[k]);
  }
  return '';
}

function optStr(o: Record<string, unknown>, ...keys: string[]): string | undefined {
  const v = str(o, ...keys);
  return v || undefined;
}

function num(o: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    if (o[k] != null) return Number(o[k]);
  }
  return 0;
}

function optNum(o: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const k of keys) {
    if (o[k] != null) return Number(o[k]);
  }
  return undefined;
}

function arr(o: Record<string, unknown>, ...keys: string[]): unknown[] {
  for (const k of keys) {
    if (Array.isArray(o[k])) return o[k] as unknown[];
  }
  return [];
}
