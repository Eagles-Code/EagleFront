import type { AccountChartRowDto } from '../../core/models/account.model';
import { BalanceType, PartnerType, type BalanceTypeValue, type PartnerTypeValue } from '../../core/models/partner.model';

function isActivePostingLeaf(row: AccountChartRowDto): boolean {
  return row.isActive && row.isLeaf && row.allowPosting && !row.isControlAccount;
}

function buildAccountIndex(chart: AccountChartRowDto[]): Map<string, AccountChartRowDto> {
  const byId = new Map<string, AccountChartRowDto>();
  for (const row of chart) {
    const id = row.publicId?.trim();
    if (id) {
      byId.set(id, row);
    }
  }
  return byId;
}

/** True when `accountPublicId` is under `parentPublicId` in the chart hierarchy. */
export function isAccountUnderParent(
  chart: AccountChartRowDto[],
  accountPublicId: string,
  parentPublicId: string | null | undefined,
): boolean {
  const parentId = parentPublicId?.trim();
  if (!parentId) {
    return true;
  }
  const byId = buildAccountIndex(chart);
  let current = byId.get(accountPublicId.trim());
  let guard = 0;
  while (current && guard < 64) {
    if (current.publicId === parentId) {
      return true;
    }
    const nextParent = current.parentAccountPublicId?.trim();
    if (!nextParent) {
      break;
    }
    current = byId.get(nextParent);
    guard += 1;
  }
  return false;
}

/** Posting leaf accounts for manual partner ledger assignment on create. */
export function filterPartnerLedgerPostingAccounts(
  chart: AccountChartRowDto[],
  partnerType: PartnerTypeValue,
  customerParentPublicId: string | null = null,
  supplierParentPublicId: string | null = null,
): AccountChartRowDto[] {
  const customerParent = customerParentPublicId?.trim() || null;
  const supplierParent = supplierParentPublicId?.trim() || null;

  return chart
    .filter((row) => {
      if (!isActivePostingLeaf(row)) {
        return false;
      }
      switch (partnerType) {
        case PartnerType.Customer:
          return customerParent ? isAccountUnderParent(chart, row.publicId, customerParent) : true;
        case PartnerType.Supplier:
          return supplierParent ? isAccountUnderParent(chart, row.publicId, supplierParent) : true;
        case PartnerType.Both:
          if (!customerParent && !supplierParent) {
            return true;
          }
          return (
            (customerParent ? isAccountUnderParent(chart, row.publicId, customerParent) : false) ||
            (supplierParent ? isAccountUnderParent(chart, row.publicId, supplierParent) : false)
          );
        default:
          return false;
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function partnerCreateRequiresLedgerAccount(partnerType: PartnerTypeValue): boolean {
  return partnerType === PartnerType.Both;
}

export function defaultOpeningBalanceTypeForPartner(partnerType: PartnerTypeValue): BalanceTypeValue {
  return partnerType === PartnerType.Supplier ? BalanceType.Credit : BalanceType.Debit;
}
