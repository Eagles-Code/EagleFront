export type LeaveRequestStatus = 1 | 2 | 3 | 4;

export const LEAVE_REQUEST_PENDING: LeaveRequestStatus = 1;
export const LEAVE_REQUEST_APPROVED: LeaveRequestStatus = 2;
export const LEAVE_REQUEST_REJECTED: LeaveRequestStatus = 3;
export const LEAVE_REQUEST_CANCELLED: LeaveRequestStatus = 4;

export interface LeaveRequestListItemDto {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  departmentPublicId: string | null;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
  leaveTypePublicId: string;
  leaveTypeNameAr: string;
  leaveTypeNameEn: string;
  fromDate: string;
  toDate: string;
  requestedDays: number;
  status: LeaveRequestStatus;
  attachmentCount: number;
}

export interface LeaveRequestBalanceSummaryDto {
  employeePublicId: string;
  leaveTypePublicId: string;
  year: number;
  annualBalanceDays: number;
  usedDays: number;
  availableDays: number;
  requestedDays: number;
  remainingAfterRequestDays: number;
}

export interface LeaveRequestDetailDto extends LeaveRequestListItemDto {
  jobTitlePublicId: string | null;
  jobTitleNameAr: string | null;
  jobTitleNameEn: string | null;
  reason: string | null;
  approvedByUserPublicId: string | null;
  approvedAt: string | null;
  createdAt: string | null;
  balanceSummary: LeaveRequestBalanceSummaryDto | null;
}

export interface LeaveRequestAttachmentDto {
  publicId: string;
  leaveRequestPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface LeaveRequestsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId: string;
  status?: LeaveRequestStatus | null;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface LeaveRequestCreatePayload {
  employeePublicId: string;
  leaveTypePublicId: string;
  fromDate: string;
  toDate: string;
  requestedDays: number;
  reason: string | null;
}

export interface LeaveRequestUpdatePayload {
  leaveTypePublicId: string;
  fromDate: string;
  toDate: string;
  requestedDays: number;
  reason: string | null;
}
