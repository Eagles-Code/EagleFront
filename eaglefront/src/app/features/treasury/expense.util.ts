import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { DocumentStatus, type DocumentStatusValue } from '../../core/models/expense.model';

export type ExpenseStatusFilter = 'all' | 'draft' | 'posted' | 'cancelled';

export const EXPENSE_STATUS_FILTERS: ExpenseStatusFilter[] = ['all', 'draft', 'posted', 'cancelled'];

export function expenseStatusFilterKey(filter: ExpenseStatusFilter): string {
  const keys: Record<ExpenseStatusFilter, string> = {
    all: 'expenseManagement.filterStatusAll',
    draft: 'expenseManagement.filterStatusDraft',
    posted: 'expenseManagement.filterStatusPosted',
    cancelled: 'expenseManagement.filterStatusCancelled',
  };
  return keys[filter];
}

export function listQueryFromExpenseStatusFilter(
  filter: ExpenseStatusFilter,
): DocumentStatusValue | null {
  switch (filter) {
    case 'draft':
      return DocumentStatus.Draft;
    case 'posted':
      return DocumentStatus.Posted;
    case 'cancelled':
      return DocumentStatus.Cancelled;
    default:
      return null;
  }
}

export function displayExpenseStatusLabelKey(status: DocumentStatusValue): string {
  if (status === DocumentStatus.Draft) {
    return 'expenseManagement.statusDraft';
  }
  if (status === DocumentStatus.Posted) {
    return 'expenseManagement.statusPosted';
  }
  if (status === DocumentStatus.Cancelled) {
    return 'expenseManagement.statusCancelled';
  }
  return 'expenseManagement.statusOther';
}

export function displayExpenseStatusBadgeClass(status: DocumentStatusValue): string {
  if (status === DocumentStatus.Draft) {
    return 'em-badge em-badge--draft';
  }
  if (status === DocumentStatus.Posted) {
    return 'em-badge em-badge--posted';
  }
  if (status === DocumentStatus.Cancelled) {
    return 'em-badge em-badge--cancelled';
  }
  return 'em-badge';
}

export function canEditExpense(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostExpense(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canCancelExpense(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function formatExpenseDate(value: string | null | undefined, lang: string): string {
  if (!value?.trim()) {
    return '—';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function resolveExpenseError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('expenseManagement.errorForbidden');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}
