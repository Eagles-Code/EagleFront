export interface AccountingSettingDetailDto {
  publicId: string;
  organizationPublicId: string;
  defaultSalesRevenueAccountPublicId: string | null;
  defaultSalesReturnAccountPublicId: string | null;
  defaultPurchaseAccountPublicId: string | null;
  defaultPurchaseReturnAccountPublicId: string | null;
  maintenanceRevenueAccountPublicId: string | null;
  maintenanceCogsAccountPublicId: string | null;
  maintenanceInventoryAccountPublicId: string | null;
  openingBalancesCounterpartAccountPublicId: string | null;
  defaultNotesReceivableAccountPublicId: string | null;
  defaultNotesPayableAccountPublicId: string | null;
  defaultCardBankAccountPublicId: string | null;
  defaultInstapayBankAccountPublicId: string | null;
  defaultElectronicWalletPublicId: string | null;
  autoPostSalesInvoices: boolean;
  inventoryAdjustmentGainAccountPublicId: string | null;
  inventoryAdjustmentLossAccountPublicId: string | null;
  inventoryDamageExpenseAccountPublicId: string | null;
  inventoryExpiryLossAccountPublicId: string | null;
  defaultGrniAccountPublicId: string | null;
  defaultCommissionExpenseAccountPublicId: string | null;
  defaultCommissionPayableAccountPublicId: string | null;
}

export interface AccountingSettingUpsertPayload {
  defaultSalesRevenueAccountPublicId: string | null;
  defaultSalesReturnAccountPublicId: string | null;
  defaultPurchaseAccountPublicId: string | null;
  defaultPurchaseReturnAccountPublicId: string | null;
  maintenanceRevenueAccountPublicId: string | null;
  maintenanceCogsAccountPublicId: string | null;
  maintenanceInventoryAccountPublicId: string | null;
  openingBalancesCounterpartAccountPublicId: string | null;
  defaultNotesReceivableAccountPublicId: string | null;
  defaultNotesPayableAccountPublicId: string | null;
  defaultCardBankAccountPublicId: string | null;
  defaultInstapayBankAccountPublicId: string | null;
  defaultElectronicWalletPublicId: string | null;
  autoPostSalesInvoices: boolean;
  inventoryAdjustmentGainAccountPublicId: string | null;
  inventoryAdjustmentLossAccountPublicId: string | null;
  inventoryDamageExpenseAccountPublicId: string | null;
  inventoryExpiryLossAccountPublicId: string | null;
  defaultGrniAccountPublicId: string | null;
  defaultCommissionExpenseAccountPublicId: string | null;
  defaultCommissionPayableAccountPublicId: string | null;
}
