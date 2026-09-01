import type { PagedResult } from './api-response.model';

export type HrRequestType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type HrRequestStatus = 1 | 2 | 3 | 4 | 5 | 6;

export const HR_REQUEST_TYPE = {
  loan: 1,
  mission: 2,
  overtime: 3,
  permission: 4,
  attendanceAdjustment: 5,
  allowance: 6,
  certificate: 7,
  shiftChange: 8,
} as const satisfies Record<string, HrRequestType>;

export const HR_REQUEST_STATUS = {
  draft: 1,
  pendingApproval: 2,
  approved: 3,
  rejected: 4,
  cancelled: 5,
  closed: 6,
} as const satisfies Record<string, HrRequestStatus>;

export interface HrRequestListQuery {
  pageNumber: number;
  pageSize: number;
  requestType?: HrRequestType | null;
  status?: HrRequestStatus | null;
  employeePublicId?: string | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export type HrRequestsSummaryQuery = Omit<HrRequestListQuery, 'pageNumber' | 'pageSize'>;

export interface HrRequestCreatePayload {
  requestType: HrRequestType;
  employeePublicId: string;
  title?: string | null;
  reason?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  fromDateTime?: string | null;
  toDateTime?: string | null;
  amount?: number | null;
  quantity?: number | null;
  repaymentMonths?: number | null;
  deductionStartMonth?: string | null;
  payloadJson?: string | null;
  saveAsDraft?: boolean;
}

export interface HrRequestPayload {
  destination?: string | null;
  purpose?: string | null;
  missionType?: string | null;
  estimatedExpenses?: number | null;
  allowanceRequested?: boolean | null;
  allowanceAmount?: number | null;
  ticketAmount?: number | null;
  accommodationAmount?: number | null;
  requestedDate?: string | null;
  requestedTime?: string | null;
  estimatedDurationMinutes?: number | null;
  overtimeDate?: string | null;
}

export interface HrRequestListItemDto {
  publicId: string;
  requestNo: string;
  requestType: HrRequestType;
  status: HrRequestStatus;
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  title: string | null;
  amount: number | null;
  quantity: number | null;
  createdAt: string | null;
}

export interface HrRequestDetailDto extends HrRequestListItemDto {
  reason: string | null;
  fromDate: string | null;
  toDate: string | null;
  fromDateTime: string | null;
  toDateTime: string | null;
  repaymentMonths: number | null;
  deductionStartMonth: string | null;
  payloadJson: string | null;
  approvedBy: number | null;
  approvedAt: string | null;
  rejectedBy: number | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

export interface HrRequestAttachmentDto {
  publicId: string;
  hrRequestPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string | null;
}

export type HrRequestPagedResult = PagedResult<HrRequestListItemDto>;
