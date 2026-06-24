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
}
