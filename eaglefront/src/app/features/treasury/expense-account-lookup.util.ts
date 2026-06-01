import type { AccountChartRowDto, AccountLookupDto } from '../../core/models/account.model';
import { collectAccountDescendantIds } from '../accounts/account-tree.util';

const EXPENSE_ACCOUNT_TYPE = 5;

/**
 * Resolves top-level expense parent account(s) in the chart (AccountType = Expense, no parent).
 */
export function findExpenseParentAccountIds(chart: AccountChartRowDto[]): string[] {
  const chartIds = new Set(chart.map((r) => r.publicId));
  return chart
    .filter(
      (r) =>
        r.accountType === EXPENSE_ACCOUNT_TYPE &&
        r.isActive &&
        (!r.parentAccountPublicId || !chartIds.has(r.parentAccountPublicId)),
    )
    .map((r) => r.publicId);
}

/**
 * Posting leaf accounts under the expense section (descendants of expense parent roots).
 */
export function filterExpensePostingAccounts(
  chart: AccountChartRowDto[],
  lookup: AccountLookupDto[],
): AccountLookupDto[] {
  const parentIds = findExpenseParentAccountIds(chart);
  if (!parentIds.length) {
    return lookup.filter((a) => a.allowPosting && a.isLeaf);
  }

  const allowed = new Set<string>();
  for (const parentId of parentIds) {
    for (const id of collectAccountDescendantIds(parentId, chart)) {
      allowed.add(id);
    }
  }

  return lookup.filter((a) => allowed.has(a.publicId) && a.allowPosting && a.isLeaf);
}

export function findChartRowForLookup(
  publicId: string,
  chart: AccountChartRowDto[],
): AccountChartRowDto | undefined {
  return chart.find((r) => r.publicId === publicId);
}
