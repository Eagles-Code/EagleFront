import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';

export function resolveEmployeeListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('employeeManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('employeeManagement.errorNetwork');
    }
  }
  return i18n.translate('employeeManagement.errorGeneric');
}

export function resolveEmployeeFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('employeeForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('employeeForm.errorNetwork');
    }
  }
  return i18n.translate('employeeForm.errorGeneric');
}

export function resolveEmployeeContactsError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('employeeContacts.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('employeeContacts.errorNetwork');
    }
  }
  return i18n.translate('employeeContacts.errorGeneric');
}

export function resolveEmployeeContractsError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('employeeForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('employeeForm.errorNetwork');
    }
  }
  return i18n.translate('employeeForm.errorGeneric');
}

export function resolveEmployeeDocumentsError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('employeeForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('employeeForm.errorNetwork');
    }
  }
  return i18n.translate('employeeForm.errorGeneric');
}

export function resolveEmployeeDetailsError(err: unknown, i18n: I18nService): string {
  return resolveEmployeeFormError(err, i18n);
}

export function employeeDisplayName(
  row: { firstNameAr: string; firstNameEn: string; lastNameAr: string; lastNameEn: string },
  lang: string,
): string {
  if (lang === 'en') {
    return `${row.firstNameEn} ${row.lastNameEn}`.trim() || `${row.firstNameAr} ${row.lastNameAr}`.trim();
  }
  return `${row.firstNameAr} ${row.lastNameAr}`.trim() || `${row.firstNameEn} ${row.lastNameEn}`.trim();
}

export function employeeInitials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '?';
}

export function formatEmployeeDate(iso: string | null | undefined, lang: string): string {
  if (!iso) {
    return '—';
  }
  try {
    const d = new Date(iso + (iso.includes('T') ? '' : 'T00:00:00'));
    return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatEmployeeMoney(amount: number, lang: string): string {
  return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ar-SA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function employmentStatusLabelKey(status: number): string {
  switch (status) {
    case 2:
      return 'employeeManagement.statusOnProbation';
    case 3:
      return 'employeeManagement.statusOnLeave';
    case 4:
      return 'employeeManagement.statusSuspended';
    case 5:
      return 'employeeManagement.statusTerminated';
    case 6:
      return 'employeeManagement.statusResigned';
    default:
      return 'employeeManagement.statusActive';
  }
}

export function employmentStatusBadgeClass(status: number): string {
  switch (status) {
    case 2:
      return 'em-badge em-badge--probation';
    case 3:
      return 'em-badge em-badge--leave';
    case 4:
    case 5:
    case 6:
      return 'em-badge em-badge--muted';
    default:
      return 'em-badge em-badge--active';
  }
}

export function contractTypeLabelKey(type: number): string {
  switch (type) {
    case 2:
      return 'employeeContracts.typeFixedTerm';
    case 3:
      return 'employeeContracts.typeTemporary';
    case 4:
      return 'employeeContracts.typePartTime';
    case 5:
      return 'employeeContracts.typeInternship';
    default:
      return 'employeeContracts.typePermanent';
  }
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

export function payrollRunStatusLabelKey(status: number): string {
  switch (status) {
    case 2:
      return 'employeePayrollHistory.statusProcessing';
    case 3:
      return 'employeePayrollHistory.statusCompleted';
    case 4:
      return 'employeePayrollHistory.statusPaid';
    case 5:
      return 'employeePayrollHistory.statusCancelled';
    default:
      return 'employeePayrollHistory.statusDraft';
  }
}
