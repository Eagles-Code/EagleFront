import type { AttendanceStatus } from './attendance.model';

/** DocumentStatus: Draft=1, Posted=4, Cancelled=5 */
export type AttendanceImportDocumentStatus = 1 | 4 | 5;

export const IMPORT_STATUS_DRAFT: AttendanceImportDocumentStatus = 1;
export const IMPORT_STATUS_POSTED: AttendanceImportDocumentStatus = 4;
export const IMPORT_STATUS_CANCELLED: AttendanceImportDocumentStatus = 5;

/** AttendanceImportSource: Excel=1, ZktDevice=2 */
export type AttendanceImportSource = 1 | 2;

export const IMPORT_SOURCE_EXCEL: AttendanceImportSource = 1;
export const IMPORT_SOURCE_ZKT: AttendanceImportSource = 2;

/** AttendanceImportLineStatus */
export type AttendanceImportLineStatus = 1 | 2 | 3 | 4;

export const LINE_MATCHED: AttendanceImportLineStatus = 1;
export const LINE_UNKNOWN: AttendanceImportLineStatus = 2;
export const LINE_CONFLICT: AttendanceImportLineStatus = 3;
export const LINE_SKIPPED: AttendanceImportLineStatus = 4;

export interface AttendanceImportSummary {
  matched: number;
  unknown: number;
  conflict: number;
  skipped: number;
  totalLines: number;
}

export interface AttendanceImportBatchListItemDto {
  publicId: string;
  branchPublicId: string;
  source: AttendanceImportSource;
  status: AttendanceImportDocumentStatus;
  fromDate: string;
  toDate: string;
  importedAt: string;
  sourceFileName: string | null;
  summaryJson: string | null;
  devicePublicId: string | null;
  deviceName: string | null;
}

export interface AttendanceImportLineDto {
  publicId: string;
  deviceUserId: string;
  employeePublicId: string | null;
  employeeCode: string | null;
  employeeNameAr: string | null;
  employeeNameEn: string | null;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  proposedStatus: AttendanceStatus;
  lineStatus: AttendanceImportLineStatus;
  overwriteOnPost: boolean;
  notes: string | null;
}

export interface AttendanceImportBatchDetailDto {
  publicId: string;
  branchPublicId: string;
  source: AttendanceImportSource;
  status: AttendanceImportDocumentStatus;
  fromDate: string;
  toDate: string;
  importedAt: string;
  sourceFileName: string | null;
  summaryJson: string | null;
  devicePublicId: string | null;
  deviceName: string | null;
  lines: AttendanceImportLineDto[];
}

export interface AttendanceDeviceListItemDto {
  publicId: string;
  branchPublicId: string;
  name: string;
  ipAddress: string;
  port: number;
  commKey: number;
  isActive: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface AttendanceImportsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId: string;
  status?: AttendanceImportDocumentStatus | null;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface AttendanceDevicesListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId: string;
}

export interface AttendanceDeviceCreatePayload {
  branchPublicId: string;
  name: string;
  ipAddress: string;
  port: number;
  commKey: number;
  isActive: boolean;
}

export interface AttendanceDeviceUpdatePayload extends AttendanceDeviceCreatePayload {}

export interface UpdateAttendanceImportLinePayload {
  employeePublicId?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  proposedStatus?: AttendanceStatus;
  skip?: boolean;
  overwriteOnPost?: boolean;
}

/** ZKT device read strategy: auto | buffered | direct */
export type ZktAttendanceReadMode = 'auto' | 'buffered' | 'direct';

export interface ZktAttendanceReadMethodDto {
  mode: ZktAttendanceReadMode;
  succeeded: boolean;
  totalPunches: number;
  punchesInRange: number;
  minDate: string | null;
  maxDate: string | null;
  error: string | null;
}
