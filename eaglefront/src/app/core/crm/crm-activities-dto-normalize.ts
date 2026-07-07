import type { PagedResult } from '../models/api-response.model';
import { extractCreatedPublicId } from '../partners/partner-dto-normalize';
import type {
  CrmActivityListItemDto,
  CrmDashboardDto,
  ForecastReportDto,
  PipelineStageDurationReportDto,
  SalesFunnelReportDto,
  SalesRepPerformanceReportDto,
} from './crm-activity.model';
import {
  crmAsRecord,
  crmBool,
  crmDateOrNull,
  crmEnumNum,
  crmNum,
  crmNumOrNull,
  crmStr,
  crmStrNull,
  normalizePagedCrmResult,
} from './crm-dto-shared';
import { CRM_ACTIVITY_PRIORITY_MAP, CRM_ACTIVITY_TYPE_MAP } from './crm-enum-maps';

export { extractCreatedPublicId };

export function normalizeCrmActivityListItem(raw: unknown): CrmActivityListItemDto {
  const o = crmAsRecord(raw);
  return {
    publicId: crmStrNull(o, 'publicId', 'PublicId') ?? '',
    leadPublicId: crmStrNull(o, 'leadPublicId', 'LeadPublicId'),
    opportunityPublicId: crmStrNull(o, 'opportunityPublicId', 'OpportunityPublicId'),
    activityType: crmEnumNum(o, 'activityType', 'ActivityType', CRM_ACTIVITY_TYPE_MAP, 1) as CrmActivityListItemDto['activityType'],
    subject: crmStr(o, 'subject', 'Subject'),
    dueDate: crmDateOrNull(o, 'dueDate', 'DueDate'),
    completedDate: crmDateOrNull(o, 'completedDate', 'CompletedDate'),
    isCompleted: crmBool(o, 'isCompleted', 'IsCompleted'),
    priority: crmEnumNum(o, 'priority', 'Priority', CRM_ACTIVITY_PRIORITY_MAP, 2) as CrmActivityListItemDto['priority'],
    assignedToEmployeePublicId: crmStrNull(o, 'assignedToEmployeePublicId', 'AssignedToEmployeePublicId'),
    assignedToEmployeeNameEn: crmStrNull(o, 'assignedToEmployeeNameEn', 'AssignedToEmployeeNameEn'),
    notes: crmStrNull(o, 'notes', 'Notes'),
    outcome: crmStrNull(o, 'outcome', 'Outcome'),
    reminderDate: crmDateOrNull(o, 'reminderDate', 'ReminderDate'),
  };
}

export function normalizePagedActivityResult(raw: unknown): PagedResult<CrmActivityListItemDto> {
  return normalizePagedCrmResult(raw, normalizeCrmActivityListItem);
}

export function normalizeActivityList(raw: unknown): CrmActivityListItemDto[] {
  if (Array.isArray(raw)) {
    return raw.map(normalizeCrmActivityListItem);
  }
  return normalizePagedActivityResult(raw).items ?? [];
}

export function normalizeCrmDashboard(raw: unknown): CrmDashboardDto {
  const o = crmAsRecord(raw);
  return {
    totalLeads: crmNum(o, 'totalLeads', 'TotalLeads', 0),
    qualifiedLeads: crmNum(o, 'qualifiedLeads', 'QualifiedLeads', 0),
    conversionRatePercent: crmNum(o, 'conversionRatePercent', 'ConversionRatePercent', 0),
    pipelineValue: crmNum(o, 'pipelineValue', 'PipelineValue', 0),
    weightedPipelineValue: crmNum(o, 'weightedPipelineValue', 'WeightedPipelineValue', 0),
    wonOpportunities: crmNum(o, 'wonOpportunities', 'WonOpportunities', 0),
    lostOpportunities: crmNum(o, 'lostOpportunities', 'LostOpportunities', 0),
    wonValue: crmNum(o, 'wonValue', 'WonValue', 0),
    lostValue: crmNum(o, 'lostValue', 'LostValue', 0),
    activitiesToday: crmNum(o, 'activitiesToday', 'ActivitiesToday', 0),
    followUpsDue: crmNum(o, 'followUpsDue', 'FollowUpsDue', 0),
  };
}

export function normalizeSalesFunnelReport(raw: unknown): SalesFunnelReportDto {
  const o = crmAsRecord(raw);
  const stagesRaw = o['stages'] ?? o['Stages'];
  const stages = Array.isArray(stagesRaw)
    ? stagesRaw.map((row) => {
        const s = crmAsRecord(row);
        return {
          pipelineStagePublicId: crmStrNull(s, 'pipelineStagePublicId', 'PipelineStagePublicId') ?? '',
          stageNameAr: crmStr(s, 'stageNameAr', 'StageNameAr'),
          stageNameEn: crmStr(s, 'stageNameEn', 'StageNameEn'),
          order: crmNum(s, 'order', 'Order', 0),
          opportunityCount: crmNum(s, 'opportunityCount', 'OpportunityCount', 0),
          totalEstimatedValue: crmNum(s, 'totalEstimatedValue', 'TotalEstimatedValue', 0),
          weightedValue: crmNum(s, 'weightedValue', 'WeightedValue', 0),
        };
      })
    : [];
  return {
    stages,
    totalOpenOpportunities: crmNum(o, 'totalOpenOpportunities', 'TotalOpenOpportunities', 0),
    totalEstimatedValue: crmNum(o, 'totalEstimatedValue', 'TotalEstimatedValue', 0),
  };
}

export function normalizeForecastReport(raw: unknown): ForecastReportDto {
  const o = crmAsRecord(raw);
  const periodsRaw = o['periods'] ?? o['Periods'];
  const periods = Array.isArray(periodsRaw)
    ? periodsRaw.map((row) => {
        const p = crmAsRecord(row);
        return {
          year: crmNum(p, 'year', 'Year', 0),
          month: crmNum(p, 'month', 'Month', 0),
          opportunityCount: crmNum(p, 'opportunityCount', 'OpportunityCount', 0),
          estimatedValue: crmNum(p, 'estimatedValue', 'EstimatedValue', 0),
          weightedForecast: crmNum(p, 'weightedForecast', 'WeightedForecast', 0),
        };
      })
    : [];
  return {
    periods,
    totalForecast: crmNum(o, 'totalForecast', 'TotalForecast', 0),
  };
}

export function normalizeSalesRepPerformanceReport(raw: unknown): SalesRepPerformanceReportDto {
  const o = crmAsRecord(raw);
  const rowsRaw = o['rows'] ?? o['Rows'];
  const rows = Array.isArray(rowsRaw)
    ? rowsRaw.map((row) => {
        const r = crmAsRecord(row);
        return {
          salesRepresentativePublicId: crmStrNull(r, 'salesRepresentativePublicId', 'SalesRepresentativePublicId'),
          salesRepresentativeNameAr: crmStr(r, 'salesRepresentativeNameAr', 'SalesRepresentativeNameAr'),
          salesRepresentativeNameEn: crmStr(r, 'salesRepresentativeNameEn', 'SalesRepresentativeNameEn'),
          leadsCreated: crmNum(r, 'leadsCreated', 'LeadsCreated', 0),
          leadsConverted: crmNum(r, 'leadsConverted', 'LeadsConverted', 0),
          openOpportunities: crmNum(r, 'openOpportunities', 'OpenOpportunities', 0),
          wonOpportunities: crmNum(r, 'wonOpportunities', 'WonOpportunities', 0),
          lostOpportunities: crmNum(r, 'lostOpportunities', 'LostOpportunities', 0),
          pipelineValue: crmNum(r, 'pipelineValue', 'PipelineValue', 0),
          wonValue: crmNum(r, 'wonValue', 'WonValue', 0),
        };
      })
    : [];
  return { rows };
}

export function normalizePipelineStageDurationReport(raw: unknown): PipelineStageDurationReportDto {
  const o = crmAsRecord(raw);
  const stagesRaw = o['stages'] ?? o['Stages'];
  const stages = Array.isArray(stagesRaw)
    ? stagesRaw.map((row) => {
        const s = crmAsRecord(row);
        return {
          pipelineStagePublicId: crmStrNull(s, 'pipelineStagePublicId', 'PipelineStagePublicId') ?? '',
          stageNameAr: crmStr(s, 'stageNameAr', 'StageNameAr'),
          stageNameEn: crmStr(s, 'stageNameEn', 'StageNameEn'),
          order: crmNum(s, 'order', 'Order', 0),
          transitionCount: crmNum(s, 'transitionCount', 'TransitionCount', 0),
          averageDays: crmNumOrNull(s, 'averageDays', 'AverageDays') ?? 0,
          minDays: crmNumOrNull(s, 'minDays', 'MinDays') ?? 0,
          maxDays: crmNumOrNull(s, 'maxDays', 'MaxDays') ?? 0,
        };
      })
    : [];
  return { stages };
}
