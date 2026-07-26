import type {
  AccountingSettingDetailDto,
} from '../models/accounting-setting.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}

export function normalizeAccountingSettingDetail(raw: unknown): AccountingSettingDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    organizationPublicId:
      normalizeGuidString(str(o, 'organizationPublicId', 'OrganizationPublicId')) ||
      str(o, 'organizationPublicId', 'OrganizationPublicId'),
    defaultSalesRevenueAccountPublicId: strNull(o, 'defaultSalesRevenueAccountPublicId', 'DefaultSalesRevenueAccountPublicId'),
    defaultSalesReturnAccountPublicId: strNull(o, 'defaultSalesReturnAccountPublicId', 'DefaultSalesReturnAccountPublicId'),
    defaultPurchaseAccountPublicId: strNull(o, 'defaultPurchaseAccountPublicId', 'DefaultPurchaseAccountPublicId'),
    defaultPurchaseReturnAccountPublicId: strNull(
      o,
      'defaultPurchaseReturnAccountPublicId',
      'DefaultPurchaseReturnAccountPublicId',
    ),
    maintenanceRevenueAccountPublicId: strNull(o, 'maintenanceRevenueAccountPublicId', 'MaintenanceRevenueAccountPublicId'),
    maintenanceCogsAccountPublicId: strNull(o, 'maintenanceCogsAccountPublicId', 'MaintenanceCogsAccountPublicId'),
    maintenanceInventoryAccountPublicId: strNull(
      o,
      'maintenanceInventoryAccountPublicId',
      'MaintenanceInventoryAccountPublicId',
    ),
    openingBalancesCounterpartAccountPublicId: strNull(
      o,
      'openingBalancesCounterpartAccountPublicId',
      'OpeningBalancesCounterpartAccountPublicId',
    ),
    defaultNotesReceivableAccountPublicId: strNull(
      o,
      'defaultNotesReceivableAccountPublicId',
      'DefaultNotesReceivableAccountPublicId',
    ),
    defaultNotesPayableAccountPublicId: strNull(
      o,
      'defaultNotesPayableAccountPublicId',
      'DefaultNotesPayableAccountPublicId',
    ),
    defaultCardBankAccountPublicId: strNull(o, 'defaultCardBankAccountPublicId', 'DefaultCardBankAccountPublicId'),
    defaultInstapayBankAccountPublicId: strNull(
      o,
      'defaultInstapayBankAccountPublicId',
      'DefaultInstapayBankAccountPublicId',
    ),
    defaultElectronicWalletPublicId: strNull(
      o,
      'defaultElectronicWalletPublicId',
      'DefaultElectronicWalletPublicId',
    ),
    autoPostSalesInvoices: bool(o, 'autoPostSalesInvoices', 'AutoPostSalesInvoices', true),
    inventoryAdjustmentGainAccountPublicId: strNull(
      o,
      'inventoryAdjustmentGainAccountPublicId',
      'InventoryAdjustmentGainAccountPublicId',
    ),
    inventoryAdjustmentLossAccountPublicId: strNull(
      o,
      'inventoryAdjustmentLossAccountPublicId',
      'InventoryAdjustmentLossAccountPublicId',
    ),
    inventoryDamageExpenseAccountPublicId: strNull(
      o,
      'inventoryDamageExpenseAccountPublicId',
      'InventoryDamageExpenseAccountPublicId',
    ),
    inventoryExpiryLossAccountPublicId: strNull(
      o,
      'inventoryExpiryLossAccountPublicId',
      'InventoryExpiryLossAccountPublicId',
    ),
    defaultGrniAccountPublicId: strNull(o, 'defaultGrniAccountPublicId', 'DefaultGrniAccountPublicId'),
    defaultCommissionExpenseAccountPublicId: strNull(
      o,
      'defaultCommissionExpenseAccountPublicId',
      'DefaultCommissionExpenseAccountPublicId',
    ),
    defaultCommissionPayableAccountPublicId: strNull(
      o,
      'defaultCommissionPayableAccountPublicId',
      'DefaultCommissionPayableAccountPublicId',
    ),
  };
}
