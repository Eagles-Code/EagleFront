import type { PagedResult } from '../models/api-response.model';
import type {
  EmployeePayslipRedesignedDto,
  PayrollCrudPagedResult,
  PayrollCrudRow,
  PayrollPrimitive,
  PayrollRuleItemDto,
  PayrollRuleItemsByEmployeeDto,
  PayslipCategoryGroupDto,
  SalaryRuleAmountType,
  SalaryRuleConditionType,
  SalaryRuleDto,
  SalaryStructureDto,
  SalaryStructureListItemDto,
  WageType,
  PayFrequency,
  WorkEntryDto,
  WorkEntrySource,
  WorkEntryState,
} from '../models/payroll-domain.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

type RawObject = Record<string, unknown>;

function obj(raw: unknown): RawObject {
  return raw && typeof raw === 'object' ? (raw as RawObject) : {};
}

function read(raw: unknown, ...keys: string[]): unknown {
  const o = obj(raw);
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(o, key)) {
      return o[key];
    }
  }
  return undefined;
}

function str(raw: unknown, ...keys: string[]): string {
  for (const key of keys) {
    const value = read(raw, key);
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number') {
      return String(value);
    }
  }
  return '';
}

function nullableStr(raw: unknown, ...keys: string[]): string | null {
  const value = str(raw, ...keys).trim();
  return value || null;
}

function publicId(raw: unknown, ...keys: string[]): string {
  const value = str(raw, ...keys);
  return normalizeGuidString(value) || value;
}

function num(raw: unknown, ...keys: string[]): number {
  for (const key of keys) {
    const value = read(raw, key);
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return 0;
}

function nullableNum(raw: unknown, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = read(raw, key);
    if (value === null || value === undefined || value === '') {
      continue;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function bool(raw: unknown, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = read(raw, key);
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
  }
  return false;
}

function enumString<T extends string>(raw: unknown, fallback: T, ...keys: string[]): T {
  const value = str(raw, ...keys).trim();
  return (value ? value.charAt(0).toLowerCase() + value.slice(1) : fallback) as T;
}

function paged<T>(raw: unknown, mapItem: (item: unknown) => T): PagedResult<T> {
  const o = obj(raw);
  const itemsRaw = read(o, 'items', 'Items');
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(mapItem) : Array.isArray(raw) ? raw.map(mapItem) : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber') || 1,
    pageSize: num(o, 'pageSize', 'PageSize') || items.length,
    totalCount: num(o, 'totalCount', 'TotalCount') || items.length,
    totalPages: num(o, 'totalPages', 'TotalPages') || 1,
  };
}

export function normalizePayrollCrudRow(raw: unknown): PayrollCrudRow {
  const o = obj(raw);
  const row: PayrollCrudRow = {};
  for (const [key, value] of Object.entries(o)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
      row[key.charAt(0).toLowerCase() + key.slice(1)] = value as PayrollPrimitive;
    }
  }
  const id = publicId(o, 'publicId', 'PublicId');
  if (id) {
    row['publicId'] = id;
  }
  return row;
}

export function normalizePagedPayrollCrudResult(raw: unknown): PayrollCrudPagedResult {
  return paged(raw, normalizePayrollCrudRow);
}

export function normalizeSalaryStructureListItem(raw: unknown): SalaryStructureListItemDto {
  return {
    publicId: publicId(raw, 'publicId', 'PublicId'),
    structureTypePublicId: publicId(raw, 'structureTypePublicId', 'StructureTypePublicId'),
    structureTypeName: str(raw, 'structureTypeName', 'StructureTypeName'),
    name: str(raw, 'name', 'Name'),
    rulesCount: num(raw, 'rulesCount', 'RulesCount'),
  };
}

export function normalizePagedSalaryStructures(raw: unknown): PagedResult<SalaryStructureListItemDto> {
  return paged(raw, normalizeSalaryStructureListItem);
}

export function normalizeSalaryStructure(raw: unknown): SalaryStructureDto {
  const rulesRaw = read(raw, 'rules', 'Rules');
  return {
    ...normalizeSalaryStructureListItem(raw),
    rules: Array.isArray(rulesRaw) ? rulesRaw.map(normalizeSalaryRule) : [],
  };
}

export function normalizeSalaryRule(raw: unknown): SalaryRuleDto {
  return {
    publicId: publicId(raw, 'publicId', 'PublicId'),
    salaryStructurePublicId: nullableStr(raw, 'salaryStructurePublicId', 'SalaryStructurePublicId'),
    salaryStructureName: nullableStr(raw, 'salaryStructureName', 'SalaryStructureName'),
    sequence: num(raw, 'sequence', 'Sequence'),
    code: str(raw, 'code', 'Code'),
    name: str(raw, 'name', 'Name'),
    categoryPublicId: publicId(raw, 'categoryPublicId', 'CategoryPublicId'),
    categoryCode: str(raw, 'categoryCode', 'CategoryCode'),
    categoryName: str(raw, 'categoryName', 'CategoryName'),
    conditionType: enumString<SalaryRuleConditionType>(raw, 'always', 'conditionType', 'ConditionType'),
    conditionExpression: nullableStr(raw, 'conditionExpression', 'ConditionExpression'),
    amountType: enumString<SalaryRuleAmountType>(raw, 'fixed', 'amountType', 'AmountType'),
    fixedAmount: nullableNum(raw, 'fixedAmount', 'FixedAmount'),
    percentage: nullableNum(raw, 'percentage', 'Percentage'),
    amountExpression: nullableStr(raw, 'amountExpression', 'AmountExpression'),
    debitAccountPublicId: nullableStr(raw, 'debitAccountPublicId', 'DebitAccountPublicId'),
    debitAccountName: nullableStr(raw, 'debitAccountName', 'DebitAccountName'),
    creditAccountPublicId: nullableStr(raw, 'creditAccountPublicId', 'CreditAccountPublicId'),
    creditAccountName: nullableStr(raw, 'creditAccountName', 'CreditAccountName'),
    appearsOnPayslip: bool(raw, 'appearsOnPayslip', 'AppearsOnPayslip'),
  };
}

export function normalizePagedSalaryRules(raw: unknown): PagedResult<SalaryRuleDto> {
  return paged(raw, normalizeSalaryRule);
}

export function normalizeWorkEntry(raw: unknown): WorkEntryDto {
  return {
    publicId: publicId(raw, 'publicId', 'PublicId'),
    payrollRunPublicId: nullableStr(raw, 'payrollRunPublicId', 'PayrollRunPublicId', 'runPublicId', 'RunPublicId'),
    employeePublicId: publicId(raw, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(raw, 'employeeCode', 'EmployeeCode'),
    employeeName: str(raw, 'employeeName', 'EmployeeName', 'employeeNameEn', 'EmployeeNameEn'),
    date: str(raw, 'date', 'Date', 'workDate', 'WorkDate'),
    dateFrom: nullableStr(raw, 'dateFrom', 'DateFrom', 'startDate', 'StartDate'),
    dateTo: nullableStr(raw, 'dateTo', 'DateTo', 'endDate', 'EndDate'),
    hours: num(raw, 'hours', 'Hours'),
    workEntryTypePublicId: publicId(raw, 'workEntryTypePublicId', 'WorkEntryTypePublicId'),
    workEntryTypeName: str(raw, 'workEntryTypeName', 'WorkEntryTypeName', 'typeName', 'TypeName'),
    source: enumString<WorkEntrySource>(raw, 'manual', 'source', 'Source'),
    state: enumString<WorkEntryState>(raw, 'draft', 'state', 'State'),
    conflictReason: nullableStr(raw, 'conflictReason', 'ConflictReason', 'conflictMessage', 'ConflictMessage', 'reason', 'Reason'),
  };
}

export function normalizePagedWorkEntries(raw: unknown): PagedResult<WorkEntryDto> {
  return paged(raw, normalizeWorkEntry);
}

export function normalizePayrollRuleItem(raw: unknown): PayrollRuleItemDto {
  return {
    publicId: publicId(raw, 'publicId', 'PublicId'),
    employeePublicId: publicId(raw, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(raw, 'employeeCode', 'EmployeeCode'),
    ruleCode: str(raw, 'ruleCode', 'RuleCode'),
    ruleName: str(raw, 'ruleName', 'RuleName'),
    categoryCode: str(raw, 'categoryCode', 'CategoryCode'),
    categoryName: str(raw, 'categoryName', 'CategoryName'),
    amount: num(raw, 'amount', 'Amount'),
    debitAccountName: nullableStr(raw, 'debitAccountName', 'DebitAccountName'),
    creditAccountName: nullableStr(raw, 'creditAccountName', 'CreditAccountName'),
    costCenterName: nullableStr(raw, 'costCenterName', 'CostCenterName'),
    appearsOnPayslip: bool(raw, 'appearsOnPayslip', 'AppearsOnPayslip'),
    quantityDays: nullableNum(raw, 'quantityDays', 'QuantityDays'),
  };
}

export function normalizePayrollRuleItemsByEmployee(raw: unknown): PayrollRuleItemsByEmployeeDto {
  return {
    employeePublicId: publicId(raw, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(raw, 'employeeCode', 'EmployeeCode'),
    employeeNameAr: str(raw, 'employeeNameAr', 'EmployeeNameAr'),
    employeeNameEn: str(raw, 'employeeNameEn', 'EmployeeNameEn'),
    lineCount: num(raw, 'lineCount', 'LineCount'),
    totalEarnings: num(raw, 'totalEarnings', 'TotalEarnings'),
    totalDeductions: num(raw, 'totalDeductions', 'TotalDeductions'),
    netPay: num(raw, 'netPay', 'NetPay'),
  };
}

export function normalizePayslipGroup(raw: unknown): PayslipCategoryGroupDto {
  const linesRaw = read(raw, 'lines', 'Lines');
  return {
    categoryCode: str(raw, 'categoryCode', 'CategoryCode'),
    categoryName: str(raw, 'categoryName', 'CategoryName'),
    amount: num(raw, 'amount', 'Amount'),
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizePayrollRuleItem) : [],
  };
}

export function normalizeEmployeePayslipRedesigned(raw: unknown): EmployeePayslipRedesignedDto {
  const employee = obj(read(raw, 'employee', 'Employee'));
  const run = obj(read(raw, 'run', 'Run'));
  const linesRaw = read(raw, 'lines', 'Lines');
  const groupsRaw = read(raw, 'groups', 'Groups', 'categoryGroups', 'CategoryGroups');
  return {
    employee: {
      publicId: publicId(employee, 'publicId', 'PublicId'),
      employeeCode: str(employee, 'employeeCode', 'EmployeeCode'),
      nameAr: str(employee, 'nameAr', 'NameAr'),
      nameEn: str(employee, 'nameEn', 'NameEn'),
      departmentNameAr: nullableStr(employee, 'departmentNameAr', 'DepartmentNameAr'),
      departmentNameEn: nullableStr(employee, 'departmentNameEn', 'DepartmentNameEn'),
    },
    run: {
      publicId: publicId(run, 'publicId', 'PublicId'),
      runCode: str(run, 'runCode', 'RunCode'),
      periodStart: str(run, 'periodStart', 'PeriodStart'),
      periodEnd: str(run, 'periodEnd', 'PeriodEnd'),
    },
    groups: Array.isArray(groupsRaw) ? groupsRaw.map(normalizePayslipGroup) : [],
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizePayrollRuleItem) : [],
    totalEarnings: num(raw, 'totalEarnings', 'TotalEarnings'),
    totalDeductions: num(raw, 'totalDeductions', 'TotalDeductions'),
    netPay: num(raw, 'netPay', 'NetPay'),
  };
}
