/** Matches backend `AuditActionType` enum (PlatformEnums.cs). */
export const AUDIT_ACTION_TYPES = [
  'Create',
  'Update',
  'Delete',
  'Post',
  'Cancel',
  'Approve',
  'Reject',
  'Login',
  'Logout',
  'Print',
  'Notify',
  'SendEmail',
  'Submit',
  'Receive',
  'Resolve',
] as const;

export type AuditActionType = (typeof AUDIT_ACTION_TYPES)[number];

export const AUDIT_ACTION_TYPE_BY_VALUE: Record<number, AuditActionType> = {
  1: 'Create',
  2: 'Update',
  3: 'Delete',
  4: 'Post',
  5: 'Cancel',
  6: 'Approve',
  7: 'Reject',
  8: 'Login',
  9: 'Logout',
  10: 'Print',
  11: 'Notify',
  12: 'SendEmail',
  13: 'Submit',
  14: 'Receive',
  15: 'Resolve',
};

/** Row from `GET /api/reports/audit-log` — `AuditLogReportRowDto`. */
export interface AuditLogRowDto {
  publicId: string;
  occurredAt: string;
  branchPublicId: string | null;
  branchNameEn: string | null;
  branchNameAr: string | null;
  userPublicId: string | null;
  userDisplayName: string | null;
  userDisplayNameAr: string | null;
  actionType: AuditActionType;
  entityName: string;
  entityNameAr: string;
  entityNameEn: string;
  entityId: number | null;
  moduleKey: string;
  messageAr: string;
  messageEn: string;
}

export interface AuditLogListQuery {
  pageNumber: number;
  pageSize: number;
  fromDate?: string | null;
  toDate?: string | null;
  branchPublicId?: string | null;
  userPublicId?: string | null;
  entityName?: string | null;
  actionType?: AuditActionType | null;
}

export interface AuditLogExportQuery {
  locale: string;
  fromDate?: string | null;
  toDate?: string | null;
  branchPublicId?: string | null;
  userPublicId?: string | null;
  entityName?: string | null;
  actionType?: AuditActionType | null;
}
