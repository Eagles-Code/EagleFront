import type { AccountChartRowDto } from '../../core/models/account.model';
import { BalanceType, PartnerType, type BalanceTypeValue, type PartnerTypeValue } from '../../core/models/partner.model';

/** Parent GL accounts under which the API creates a partner sub-account. */
export function filterPartnerLedgerParentAccounts(
  chart: AccountChartRowDto[],
  partnerType: PartnerTypeValue,
): AccountChartRowDto[] {
  return chart.filter((row) => {
    if (!row.isActive || row.isLeaf) {
      return false;
    }
    switch (partnerType) {
      case PartnerType.Customer:
        return row.accountType === 1;
      case PartnerType.Supplier:
        return row.accountType === 2;
      case PartnerType.Both:
        return row.accountType === 1 || row.accountType === 2;
      default:
        return false;
    }
  });
}

export function defaultOpeningBalanceTypeForPartner(partnerType: PartnerTypeValue): BalanceTypeValue {
  return partnerType === PartnerType.Supplier ? BalanceType.Credit : BalanceType.Debit;
}
