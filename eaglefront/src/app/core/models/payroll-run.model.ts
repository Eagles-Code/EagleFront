/** PayrollRunStatus per API (Draft=1 … Cancelled=4). */
export type PayrollRunStatus = 1 | 2 | 3 | 4;

/** PayrollItemType per docs/13-PAYROLL */
export type PayrollItemType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** PaymentMethodType — TreasuryEnums */
export type PaymentMethodType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const PAYROLL_RUN_DRAFT: PayrollRunStatus = 1;
export const PAYROLL_RUN_PROCESSING: PayrollRunStatus = 2;
export const PAYROLL_RUN_COMPLETED: PayrollRunStatus = 3;
export const PAYROLL_RUN_CANCELLED: PayrollRunStatus = 4;

export interface PayrollRunListItemDto {
  publicId: string;
  runCode: string;
  periodStart: string;
  periodEnd: string;
  status: PayrollRunStatus;
  processedAt: string | null;
}

export interface PayrollRunDetailDto {
  publicId: string;
  branchPublicId: string;
  runCode: string;
  periodStart: string;
  periodEnd: string;
  status: PayrollRunStatus;
  processedAt: string | null;
  processedByUserPublicId: string | null;
  notes: string | null;
}

export interface PayrollItemListItemDto {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  itemType: PayrollItemType;
  amount: number;
  isEarning: boolean;
  notes?: string | null;
  costCenterPublicId?: string | null;
}

export interface PayrollRunsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId: string;
  status?: PayrollRunStatus | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface PayrollItemsListQuery {
  pageNumber: number;
  pageSize: number;
}

export interface PayrollRunCreatePayload {
  branchPublicId: string;
  periodStart: string;
  periodEnd: string;
  notes?: string | null;
}

export interface PayrollRunUpdatePayload {
  periodStart: string;
  periodEnd: string;
  notes?: string | null;
}

export interface PayrollItemUpsertPayload {
  employeePublicId: string;
  itemType: PayrollItemType;
  amount: number;
  isEarning: boolean;
  notes?: string | null;
  costCenterPublicId?: string | null;
}

export interface PayrollRunPayPayload {
  paymentDate: string;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  paymentMethod: PaymentMethodType;
}

export type PayrollGenerateItemsSource = 'ActiveEmployees' | 'ActiveContracts';

export interface PayrollGenerateItemsPayload {
  source: PayrollGenerateItemsSource;
  skipExistingEmployees?: boolean;
}

export interface PayrollGenerateItemsResultDto {
  itemsAdded: number;
  employeesSkipped: number;
}
