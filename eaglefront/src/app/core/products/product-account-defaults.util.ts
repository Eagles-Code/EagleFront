import type { AccountingSettingDetailDto } from '../models/accounting-setting.model';
import type { ProductAccountsDto, ProductAccountsUpsertPayload } from '../models/product.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

export interface ProductAccountFormValues {
  inventoryAccountPublicId: string;
  revenueAccountPublicId: string;
  cogsAccountPublicId: string;
  purchaseAccountPublicId: string;
  returnRevenueAccountPublicId: string;
  returnPurchaseAccountPublicId: string;
}

export type InheritableProductAccountField = keyof ProductAccountFormValues;

type AccountingDefaultField = keyof Pick<
  AccountingSettingDetailDto,
  | 'maintenanceInventoryAccountPublicId'
  | 'defaultSalesRevenueAccountPublicId'
  | 'maintenanceCogsAccountPublicId'
  | 'defaultPurchaseAccountPublicId'
  | 'defaultSalesReturnAccountPublicId'
  | 'defaultPurchaseReturnAccountPublicId'
>;

const FORM_TO_SETTING: Record<InheritableProductAccountField, AccountingDefaultField> = {
  inventoryAccountPublicId: 'maintenanceInventoryAccountPublicId',
  revenueAccountPublicId: 'defaultSalesRevenueAccountPublicId',
  cogsAccountPublicId: 'maintenanceCogsAccountPublicId',
  purchaseAccountPublicId: 'defaultPurchaseAccountPublicId',
  returnRevenueAccountPublicId: 'defaultSalesReturnAccountPublicId',
  returnPurchaseAccountPublicId: 'defaultPurchaseReturnAccountPublicId',
};

function withOrgDefault(
  productVal: string | null | undefined,
  defaultVal: string | null | undefined,
): string {
  const merged = productVal?.trim() || defaultVal?.trim() || '';
  return merged ? normalizeGuidString(merged) || merged : '';
}

/** Display values: product override first, otherwise accounting settings default. */
export function mergeProductAccountFormValues(
  productAccounts: ProductAccountsDto,
  settings: AccountingSettingDetailDto | null,
): ProductAccountFormValues {
  return (Object.keys(FORM_TO_SETTING) as InheritableProductAccountField[]).reduce(
    (acc, field) => {
      acc[field] = withOrgDefault(productAccounts[field], settings?.[FORM_TO_SETTING[field]]);
      return acc;
    },
    {} as ProductAccountFormValues,
  );
}

/** True when the product has no override and the org setting supplies the value. */
export function productAccountUsesOrgDefault(
  field: InheritableProductAccountField,
  productAccounts: ProductAccountsDto,
  settings: AccountingSettingDetailDto | null,
): boolean {
  const productVal = productAccounts[field]?.trim() ?? '';
  const defaultVal = settings?.[FORM_TO_SETTING[field]]?.trim() ?? '';
  return !productVal && !!defaultVal;
}

/** Persist overrides only; null inherits from accounting settings at posting time. */
export function productAccountsUpsertFromForm(
  form: ProductAccountFormValues,
  settings: AccountingSettingDetailDto | null,
): ProductAccountsUpsertPayload {
  const resolve = (field: InheritableProductAccountField): string | null => {
    const trimmed = form[field].trim();
    if (!trimmed) {
      return null;
    }
    const settingKey = FORM_TO_SETTING[field];
    const defaultTrimmed = settings?.[settingKey]?.trim() ?? '';
    const normalizedDefault = defaultTrimmed
      ? normalizeGuidString(defaultTrimmed) || defaultTrimmed
      : '';
    const normalizedTrimmed = trimmed ? normalizeGuidString(trimmed) || trimmed : '';
    if (normalizedDefault && normalizedTrimmed === normalizedDefault) {
      return null;
    }
    return normalizedTrimmed || null;
  };

  return (Object.keys(FORM_TO_SETTING) as InheritableProductAccountField[]).reduce(
    (acc, field) => {
      acc[field] = resolve(field);
      return acc;
    },
    {} as ProductAccountsUpsertPayload,
  );
}
