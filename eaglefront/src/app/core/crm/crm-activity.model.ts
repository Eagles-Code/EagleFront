import type { CrmActivityPriorityValue } from './crm-lead.model';

export const CrmActivityType = {
  Call: 1,
  Meeting: 2,
  Email: 3,
  Visit: 4,
  Task: 5,
  Reminder: 6,
} as const;

export type CrmActivityTypeValue = (typeof CrmActivityType)[keyof typeof CrmActivityType];

export interface CrmActivityListItemDto {
  publicId: string;
  leadPublicId: string | null;
  opportunityPublicId: string | null;
  activityType: CrmActivityTypeValue;
  subject: string;
  dueDate: string | null;
  completedDate: string | null;
  isCompleted: boolean;
  priority: CrmActivityPriorityValue;
  assignedToEmployeePublicId: string | null;
  assignedToEmployeeNameEn: string | null;
  notes: string | null;
  outcome: string | null;
  reminderDate: string | null;
}

export interface ActivitiesListQuery {
  pageNumber: number;
  pageSize: number;
  leadPublicId?: string | null;
  opportunityPublicId?: string | null;
  activityType?: CrmActivityTypeValue | null;
  isCompleted?: boolean | null;
  assignedToEmployeePublicId?: string | null;
  dueFromUtc?: string | null;
  dueToUtc?: string | null;
}

export interface ActivitiesCalendarQuery {
  fromUtc: string;
  toUtc: string;
  leadPublicId?: string | null;
  opportunityPublicId?: string | null;
  assignedToEmployeePublicId?: string | null;
}

export interface ScheduleActivityPayload {
  leadPublicId?: string | null;
  opportunityPublicId?: string | null;
  activityType: CrmActivityTypeValue;
  subject: string;
  dueDate?: string | null;
  priority: CrmActivityPriorityValue;
  assignedToEmployeePublicId?: string | null;
  notes?: string | null;
  reminderDate?: string | null;
}

export interface CrmDashboardDto {
  totalLeads: number;
  qualifiedLeads: number;
  conversionRatePercent: number;
  pipelineValue: number;
  weightedPipelineValue: number;
  wonOpportunities: number;
  lostOpportunities: number;
  wonValue: number;
  lostValue: number;
  activitiesToday: number;
  followUpsDue: number;
}

export interface SalesFunnelStageRowDto {
  pipelineStagePublicId: string;
  stageNameAr: string;
  stageNameEn: string;
  order: number;
  opportunityCount: number;
  totalEstimatedValue: number;
  weightedValue: number;
}

export interface SalesFunnelReportDto {
  stages: SalesFunnelStageRowDto[];
  totalOpenOpportunities: number;
  totalEstimatedValue: number;
}

export interface ForecastPeriodRowDto {
  year: number;
  month: number;
  opportunityCount: number;
  estimatedValue: number;
  weightedForecast: number;
}

export interface ForecastReportDto {
  periods: ForecastPeriodRowDto[];
  totalForecast: number;
}

export interface SalesRepPerformanceRowDto {
  salesRepresentativePublicId: string | null;
  salesRepresentativeNameAr: string;
  salesRepresentativeNameEn: string;
  leadsCreated: number;
  leadsConverted: number;
  openOpportunities: number;
  wonOpportunities: number;
  lostOpportunities: number;
  pipelineValue: number;
  wonValue: number;
}

export interface SalesRepPerformanceReportDto {
  rows: SalesRepPerformanceRowDto[];
}

export interface PipelineStageDurationRowDto {
  pipelineStagePublicId: string;
  stageNameAr: string;
  stageNameEn: string;
  order: number;
  transitionCount: number;
  averageDays: number;
  minDays: number;
  maxDays: number;
}

export interface PipelineStageDurationReportDto {
  stages: PipelineStageDurationRowDto[];
}
