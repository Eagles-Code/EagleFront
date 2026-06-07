export enum LegalRecordCategory {
  Violation = 1,
  Warning = 2,
  Penalty = 3,
  EndOfService = 4,
}

export enum LegalRecordStatus {
  Draft = 1,
  UnderInvestigation = 2,
  PendingApproval = 3,
  Approved = 4,
  Closed = 5,
}

export enum ViolationType {
  FrequentLateness = 1,
  PerformanceNegligence = 2,
  AbsenceWithoutExcuse = 3,
  Misconduct = 4,
  PolicyViolation = 5,
  Other = 99,
}

export enum WarningLevel {
  First = 1,
  Second = 2,
  Final = 3,
}

export enum PenaltyType {
  Warning = 1,
  Deduction = 2,
  Suspension = 3,
  Termination = 4,
}

export enum LeavingReasonType {
  Resignation = 1,
  Termination = 2,
  ContractEnd = 3,
  Retirement = 4,
  Other = 99,
}

export interface EndOfServiceLineItemDto {
  descriptionAr: string;
  descriptionEn: string;
  amount: number;
  isDeduction: boolean;
}

export interface LegalRecordListItemDto {
  publicId: string;
  recordNo: string;
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  departmentAr?: string;
  departmentEn?: string;
  jobTitleAr?: string;
  jobTitleEn?: string;
  category: LegalRecordCategory;
  status: LegalRecordStatus;
  actionType?: PenaltyType;
  violationType?: ViolationType;
  actionDate: string;
  reason: string;
  decidedPenaltySummary?: string;
}

export interface LegalRecordDetailDto extends LegalRecordListItemDto {
  description?: string;
  deductionAmount?: number;
  suspensionDays?: number;
  linkedRecordPublicId?: string;
  investigationNo?: string;
  incidentTime?: string;
  witnesses: string[];
  warningLevel?: WarningLevel;
  letterText?: string;
  notificationMethods: string[];
  legalBasis?: string;
  signatoryName?: string;
  activationDate?: string;
  leavingReason?: LeavingReasonType;
  endOfServiceDate?: string;
  serviceYears?: number;
  serviceMonths?: number;
  serviceDays?: number;
  lineItems: EndOfServiceLineItemDto[];
  totalEntitlements?: number;
  totalDeductions?: number;
  netAmount?: number;
  basicSalary: number;
  workflowStepsJson?: string;
}

export interface LegalDashboardDto {
  totalViolations: number;
  ongoingInvestigations: number;
  activeWarnings: number;
  recentRecords: LegalRecordListItemDto[];
  recentActivities: LegalActivityItemDto[];
}

export interface LegalActivityItemDto {
  publicId: string;
  recordNo: string;
  category: LegalRecordCategory;
  status: LegalRecordStatus;
  actionDate: string;
  updatedAt: string;
  summary: string;
}

export interface EmployeeLegalContextDto {
  employeePublicId: string;
  employeeCode: string;
  fullNameAr: string;
  fullNameEn: string;
  jobTitleAr?: string;
  jobTitleEn?: string;
  departmentAr?: string;
  departmentEn?: string;
  basicSalary: number;
  hireDate: string;
  yearsOfService: number;
  totalWarnings: number;
  absenceDays: number;
  previousWarnings: EmployeeLegalHistoryItemDto[];
}

export interface EmployeeLegalHistoryItemDto {
  publicId: string;
  recordNo: string;
  actionDate: string;
  summary: string;
  warningLevel?: WarningLevel;
}

export interface EndOfServicePreviewDto {
  employeePublicId: string;
  employeeNameAr: string;
  employeeNameEn: string;
  basicSalary: number;
  leavingReason: LeavingReasonType;
  endOfServiceDate: string;
  serviceYears: number;
  serviceMonths: number;
  serviceDays: number;
  lineItems: EndOfServiceLineItemDto[];
  totalEntitlements: number;
  totalDeductions: number;
  netAmount: number;
}

export interface LegalRecordAttachmentDto {
  publicId: string;
  legalRecordPublicId: string;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
}

export interface CreateLegalRecordPayload {
  category: LegalRecordCategory;
  employeePublicId: string;
  actionDate: string;
  reason: string;
  status: LegalRecordStatus;
  actionType?: PenaltyType;
  description?: string;
  deductionAmount?: number;
  suspensionDays?: number;
  linkedRecordPublicId?: string;
  investigationNo?: string;
  violationType?: ViolationType;
  incidentTime?: string;
  witnesses?: string[];
  warningLevel?: WarningLevel;
  letterText?: string;
  notificationMethods?: string[];
  legalBasis?: string;
  signatoryName?: string;
  activationDate?: string;
  leavingReason?: LeavingReasonType;
  endOfServiceDate?: string;
  lineItems?: EndOfServiceLineItemDto[];
}

export type UpdateLegalRecordPayload = Omit<CreateLegalRecordPayload, 'category' | 'employeePublicId' | 'status'>;
