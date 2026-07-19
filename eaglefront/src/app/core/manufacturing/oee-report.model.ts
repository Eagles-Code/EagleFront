/** `OeeWorkCenterStatus` */
export const OeeWorkCenterStatus = {
  Idle: 1,
  Operating: 2,
  Maintenance: 3,
  Stopped: 4,
} as const;

export type OeeWorkCenterStatusValue =
  (typeof OeeWorkCenterStatus)[keyof typeof OeeWorkCenterStatus];

/** `OeeAlertSeverity` */
export const OeeAlertSeverity = {
  Warning: 1,
  Critical: 2,
} as const;

export type OeeAlertSeverityValue =
  (typeof OeeAlertSeverity)[keyof typeof OeeAlertSeverity];

export type OeeReportPeriodPreset = 'today' | 'last7Days' | 'last30Days';

export interface OeeDashboardSummaryDto {
  averageOeePercent: number;
  averageAvailabilityPercent: number;
  averagePerformancePercent: number;
  averageQualityPercent: number;
  oeeTrendPercent: number;
  targetOeePercent: number;
  lowestOeePercent: number;
  highestOeePercent: number;
}

export interface OeeTrendPointDto {
  date: string;
  oeePercent: number;
}

export interface OeeWorkCenterRowDto {
  workCenterPublicId: string;
  workCenterCode: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  status: OeeWorkCenterStatusValue;
  utilizationPercent: number;
  availabilityPercent: number;
  performancePercent: number;
  qualityPercent: number;
  oeePercent: number;
  lastUpdatedAt: string | null;
}

export interface OeeAlertDto {
  severity: OeeAlertSeverityValue;
  workCenterPublicId: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  messageAr: string;
  messageEn: string;
  occurredAt: string;
}

export interface OeeDashboardDto {
  summary: OeeDashboardSummaryDto;
  trend: OeeTrendPointDto[];
  items: {
    items: OeeWorkCenterRowDto[];
    pageNumber: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  alerts: OeeAlertDto[];
}

export interface OeeReportQuery {
  branchPublicId: string;
  fromDate: string;
  toDate: string;
  search?: string | null;
  pageNumber?: number;
  pageSize?: number;
}
