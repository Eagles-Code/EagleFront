import type { PagedResult } from './api-response.model';

export type PayrollPrimitive = string | number | boolean | null;
export type PayrollCrudRow = Record<string, PayrollPrimitive>;

// TODO(api): Confirm enum numeric values with backend once the redesigned payroll API is implemented.
export type WageType = 'monthly' | 'hourly' | 'daily';
export type PayFrequency = 'monthly' | 'weekly' | 'biweekly';
export type SalaryRuleConditionType = 'always' | 'range' | 'expression';
export type SalaryRuleAmountType = 'fixed' | 'percentage' | 'expression';
export type WorkEntryState = 'draft' | 'validated' | 'conflict';
export type WorkEntrySource = 'attendance' | 'leave' | 'manual' | 'contract';

export interface PayrollDomainListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  sortDirection?: 'asc' | 'desc' | null;
}

export interface PayrollCrudConfig {
  kind:
    | 'salary-structure-types'
    | 'salary-rule-categories'
    | 'salary-rule-parameters'
    | 'work-entry-types'
    | 'payroll-other-input-types';
  title: string;
  description: string;
  endpoint: string;
  columns: PayrollCrudColumn[];
  fields: PayrollCrudField[];
}

export interface PayrollCrudColumn {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'boolean' | 'date';
}

export interface PayrollCrudField {
  key: string;
  label: string;
  input: 'text' | 'number' | 'date' | 'select' | 'checkbox';
  required?: boolean;
  options?: PayrollSelectOption[];
  placeholder?: string;
  hint?: string;
}

export interface PayrollSelectOption {
  value: string;
  label: string;
}

export interface SalaryStructureTypeDto {
  publicId: string;
  name: string;
  wageType: WageType;
  defaultPayFrequency: PayFrequency;
}

export interface SalaryStructureDto {
  publicId: string;
  structureTypePublicId: string;
  structureTypeName: string;
  name: string;
  rules: SalaryRuleDto[];
}

export interface SalaryStructureListItemDto {
  publicId: string;
  structureTypePublicId: string;
  structureTypeName: string;
  name: string;
  rulesCount: number;
}

export interface SalaryRuleCategoryDto {
  publicId: string;
  code: string;
  name: string;
  parentCategoryPublicId: string | null;
  parentCategoryName: string | null;
}

export interface SalaryRuleDto {
  publicId: string;
  salaryStructurePublicId: string | null;
  salaryStructureName: string | null;
  sequence: number;
  code: string;
  name: string;
  categoryPublicId: string;
  categoryCode: string;
  categoryName: string;
  conditionType: SalaryRuleConditionType;
  conditionExpression: string | null;
  amountType: SalaryRuleAmountType;
  fixedAmount: number | null;
  percentage: number | null;
  amountExpression: string | null;
  debitAccountPublicId: string | null;
  debitAccountName: string | null;
  creditAccountPublicId: string | null;
  creditAccountName: string | null;
  appearsOnPayslip: boolean;
}

export interface SalaryRuleUpsertPayload {
  salaryStructurePublicId: string | null;
  sequence: number;
  code: string;
  name: string;
  categoryPublicId: string;
  conditionType: SalaryRuleConditionType;
  conditionExpression: string | null;
  amountType: SalaryRuleAmountType;
  fixedAmount: number | null;
  percentage: number | null;
  amountExpression: string | null;
  debitAccountPublicId: string | null;
  creditAccountPublicId: string | null;
  appearsOnPayslip: boolean;
}

export interface WorkEntryDto {
  publicId: string;
  payrollRunPublicId: string | null;
  employeePublicId: string;
  employeeCode: string;
  employeeName: string;
  date: string;
  dateFrom: string | null;
  dateTo: string | null;
  hours: number;
  workEntryTypePublicId: string;
  workEntryTypeName: string;
  source: WorkEntrySource;
  state: WorkEntryState;
  conflictReason: string | null;
}

export interface WorkEntriesListQuery extends PayrollDomainListQuery {
  branchPublicId?: string | null;
  payrollRunPublicId?: string | null;
  employeePublicId?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  workEntryTypePublicId?: string | null;
  state?: WorkEntryState | null;
  source?: WorkEntrySource | null;
}

export interface PayrollRuleItemDto {
  publicId: string;
  employeePublicId: string;
  employeeCode: string;
  ruleCode: string;
  ruleName: string;
  categoryCode: string;
  categoryName: string;
  amount: number;
  debitAccountName: string | null;
  creditAccountName: string | null;
  costCenterName: string | null;
  appearsOnPayslip: boolean;
  quantityDays?: number | null;
}

export interface PayslipCategoryGroupDto {
  categoryCode: string;
  categoryName: string;
  amount: number;
  lines: PayrollRuleItemDto[];
}

export interface PayrollRuleItemsByEmployeeDto {
  employeePublicId: string;
  employeeCode: string;
  employeeNameAr: string;
  employeeNameEn: string;
  lineCount: number;
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
}

export interface EmployeePayslipRedesignedDto {
  employee: {
    publicId: string;
    employeeCode: string;
    nameAr: string;
    nameEn: string;
    departmentNameAr: string | null;
    departmentNameEn: string | null;
  };
  run: {
    publicId: string;
    runCode: string;
    periodStart: string;
    periodEnd: string;
  };
  groups: PayslipCategoryGroupDto[];
  lines: PayrollRuleItemDto[];
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
}

export type PayrollCrudPagedResult = PagedResult<PayrollCrudRow>;
