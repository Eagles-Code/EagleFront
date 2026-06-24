import type { AccountChartRowDto } from '../../core/models/account.model';

function filterGroupAccounts(chart: AccountChartRowDto[], accountType: number): AccountChartRowDto[] {
  return chart
    .filter((row) => row.isActive && !row.isLeaf && row.accountType === accountType)
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Asset group accounts suitable as parents for safe, bank, and wallet sub-ledgers. */
export function filterTreasuryLedgerParentAccounts(chart: AccountChartRowDto[]): AccountChartRowDto[] {
  return filterGroupAccounts(chart, 1);
}

/** Asset group accounts for auto-provisioned customer (AR) sub-ledgers. */
export function filterCustomerLedgerParentAccounts(chart: AccountChartRowDto[]): AccountChartRowDto[] {
  return filterGroupAccounts(chart, 1);
}

/** Liability group accounts for auto-provisioned supplier (AP) sub-ledgers. */
export function filterSupplierLedgerParentAccounts(chart: AccountChartRowDto[]): AccountChartRowDto[] {
  return filterGroupAccounts(chart, 2);
}
