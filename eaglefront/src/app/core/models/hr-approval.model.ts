import type { HrRequestType } from './hr-request.model';

export type HrApprovalSource = 'hr-request' | 'leave-request';

export type HrApprovalSourceFilter = 'all' | HrApprovalSource;

export interface HrApprovalRow {
  source: HrApprovalSource;
  publicId: string;
  typeLabel: string;
  typeBadgeClass: string;
  employeeLabel: string;
  subtitle: string | null;
  dateLabel: string;
  amount: number | null;
  status: number;
  statusLabel: string;
  statusBadgeClass: string;
  sortDate: string;
  hrRequestType?: HrRequestType;
}
