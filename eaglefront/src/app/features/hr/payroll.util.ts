import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { formatReportMoney } from '../../core/currency/currency.util';
import type { PayrollItemListItemDto, PayrollRunStatus } from '../../core/models/payroll-run.model';
import {
  PAYROLL_RUN_CANCELLED,
  PAYROLL_RUN_COMPLETED,
  PAYROLL_RUN_DRAFT,
  PAYROLL_RUN_PROCESSING,
} from '../../core/models/payroll-run.model';

export function resolvePayrollError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('payrollManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('payrollManagement.errorNetwork');
    }
  }
  return i18n.translate('payrollManagement.errorGeneric');
}

export function payrollRunStatusLabelKey(status: PayrollRunStatus | number): string {
  switch (status) {
    case PAYROLL_RUN_PROCESSING:
      return 'employeePayrollHistory.statusProcessing';
    case PAYROLL_RUN_COMPLETED:
      return 'employeePayrollHistory.statusCompleted';
    case PAYROLL_RUN_CANCELLED:
      return 'employeePayrollHistory.statusCancelled';
    default:
      return 'employeePayrollHistory.statusDraft';
  }
}

export function payrollRunStatusBadgeClass(status: PayrollRunStatus | number): string {
  return `${payrollRunStatusChipClass(status)} prm-badge`;
}

export function payrollRunStatusChipClass(status: PayrollRunStatus | number): string {
  switch (status) {
    case PAYROLL_RUN_PROCESSING:
      return 'hr-status-chip hr-status-chip--processing';
    case PAYROLL_RUN_COMPLETED:
      return 'hr-status-chip hr-status-chip--completed';
    case PAYROLL_RUN_CANCELLED:
      return 'hr-status-chip hr-status-chip--cancelled';
    default:
      return 'hr-status-chip hr-status-chip--draft';
  }
}

export interface PayrollItemDescriptionSource {
  itemType: number;
  notes?: string | null;
}

export function payrollItemTypeLabelKey(type: number): string {
  switch (type) {
    case 2:
      return 'employeePayrollHistory.typeAllowance';
    case 3:
      return 'employeePayrollHistory.typeOvertime';
    case 4:
      return 'employeePayrollHistory.typeBonus';
    case 5:
      return 'employeePayrollHistory.typeDeduction';
    case 6:
      return 'employeePayrollHistory.typeLoan';
    case 7:
      return 'employeePayrollHistory.typeTax';
    case 8:
      return 'employeePayrollHistory.typeInsurance';
    case 9:
      return 'employeePayrollHistory.typeSocialInsurance';
    case 10:
      return 'employeePayrollHistory.typeHealthInsurance';
    default:
      return 'employeePayrollHistory.typeBasicSalary';
  }
}

export function payrollItemDescriptionKey(item: PayrollItemDescriptionSource): string {
  const notes = item.notes?.trim().toLowerCase();
  if (item.itemType === 2 && notes === 'housing') {
    return 'employeePayrollHistory.typeHousingAllowance';
  }
  if (item.itemType === 2 && notes === 'transportation') {
    return 'employeePayrollHistory.typeTransportAllowance';
  }
  return payrollItemTypeLabelKey(item.itemType);
}

export function computePayrollTotals(items: readonly PayrollItemListItemDto[]): {
  earnings: number;
  deductions: number;
  net: number;
} {
  let earnings = 0;
  let deductions = 0;
  for (const row of items) {
    if (row.isEarning) {
      earnings += row.amount;
    } else {
      deductions += row.amount;
    }
  }
  return { earnings, deductions, net: earnings - deductions };
}

export function computePayrollRunSummary(items: readonly PayrollItemListItemDto[]): {
  earnings: number;
  deductions: number;
  net: number;
  basicSalary: number;
  allowances: number;
} {
  const totals = computePayrollTotals(items);
  let basicSalary = 0;
  let allowances = 0;
  for (const row of items) {
    if (!row.isEarning) {
      continue;
    }
    if (row.itemType === 1) {
      basicSalary += row.amount;
    } else if (row.itemType === 2 || row.itemType === 3 || row.itemType === 4) {
      allowances += row.amount;
    }
  }
  return { ...totals, basicSalary, allowances };
}

export interface EmployeePayrollBreakdown {
  basicSalary: number;
  housingAllowance: number;
  transportationAllowance: number;
  socialInsurance: number;
  healthInsurance: number;
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
}

export function computeEmployeePayrollBreakdown(
  employeePublicId: string,
  items: readonly PayrollItemListItemDto[],
): EmployeePayrollBreakdown {
  const lines = items.filter((i) => i.employeePublicId === employeePublicId);
  let basicSalary = 0;
  let housingAllowance = 0;
  let transportationAllowance = 0;
  let socialInsurance = 0;
  let healthInsurance = 0;
  let totalEarnings = 0;
  let totalDeductions = 0;

  for (const line of lines) {
    const notes = line.notes?.trim().toLowerCase();
    if (line.isEarning) {
      totalEarnings += line.amount;
      if (line.itemType === 1) {
        basicSalary += line.amount;
      } else if (line.itemType === 2 && notes === 'housing') {
        housingAllowance += line.amount;
      } else if (line.itemType === 2 && notes === 'transportation') {
        transportationAllowance += line.amount;
      }
    } else {
      totalDeductions += line.amount;
      if (line.itemType === 9) {
        socialInsurance += line.amount;
      } else if (line.itemType === 10) {
        healthInsurance += line.amount;
      }
    }
  }

  return {
    basicSalary,
    housingAllowance,
    transportationAllowance,
    socialInsurance,
    healthInsurance,
    totalEarnings,
    totalDeductions,
    netPay: totalEarnings - totalDeductions,
  };
}

export function formatPayrollDate(iso: string | null | undefined, lang: string): string {
  if (!iso) {
    return '—';
  }
  try {
    const d = new Date(iso.includes('T') ? iso : `${iso}T00:00:00`);
    return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatPayrollMoney(amount: number, lang: string, currencyCode?: string | null): string {
  return formatReportMoney(amount, lang, currencyCode);
}

export function todayInputDateValue(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function firstDayOfMonthInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function lastDayOfMonthInput(): string {
  const d = new Date();
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
}
