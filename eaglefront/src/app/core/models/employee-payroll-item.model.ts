/** PayrollItemType per docs/13-PAYROLL */
export type PayrollItemType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** PayrollRunStatus */
export type PayrollRunStatus = 1 | 2 | 3 | 4 | 5;

export interface EmployeePayrollItemDto {
  publicId: string;
  payrollRunPublicId: string;
  runCode: string;
  periodStart: string;
  periodEnd: string;
  runStatus: PayrollRunStatus;
  itemType: PayrollItemType;
  amount: number;
  isEarning: boolean;
  notes: string | null;
}

export interface EmployeePayrollItemsListQuery {
  pageNumber: number;
  pageSize: number;
  fromDate?: string | null;
  toDate?: string | null;
}
