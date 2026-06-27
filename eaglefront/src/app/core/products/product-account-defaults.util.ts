import type { AccountingSettingDetailDto } from '../models/accounting-setting.model';
import type { ProductAccountsDto, ProductAccountsUpsertPayload } from '../models/product.model';

export interface ProductAccountFormValues {
  inventoryAccountPublicId: string;
  revenueAccountPublicId: string;
  cogsAccountPublicId: string;
  purchaseAccountPublicId: string;
  returnRevenueAccountPublicId: string;
  returnPurchaseAccountPublicId: string;
}

type InheritableProductAccountField =
  | 'revenueAccountPublicId'
  | 'purchaseAccountPublicId'
  | 'returnRevenueAccountPublicId'
  | 'returnPurchaseAccountPublicId';

type AccountingDefaultField = keyof Pick<
  AccountingSettingDetailDto,
  | 'defaultSalesRevenueAccountPublicId'
  | 'defaultPurchaseAccountPublicId'
  | 'defaultSalesReturnAccountPublicId'
  | 'defaultPurchaseReturnAccountPublicId'
>;

const FORM_TO_SETTING: Record<InheritableProductAccountField, AccountingDefaultField> = {
  revenueAccountPublicId: 'defaultSalesRevenueAccountPublicId',
  purchaseAccountPublicId: 'defaultPurchaseAccountPublicId',
  returnRevenueAccountPublicId: 'defaultSalesReturnAccountPublicId',
  returnPurchaseAccountPublicId: 'defaultPurchaseReturnAccountPublicId',
};

function withOrgDefault(
  productVal: string | null | undefined,
  defaultVal: string | null | undefined,
): string {
  return productVal?.trim() || defaultVal?.trim() || '';
}

/** Display values: product override first, otherwise accounting settings default. */
export function mergeProductAccountFormValues(
  productAccounts: ProductAccountsDto,
  settings: AccountingSettingDetailDto | null,
): ProductAccountFormValues {
  return {
    inventoryAccountPublicId: productAccounts.inventoryAccountPublicId?.trim() ?? '',
    revenueAccountPublicId: withOrgDefault(
      productAccounts.revenueAccountPublicId,
      settings?.defaultSalesRevenueAccountPublicId,
    ),
    cogsAccountPublicId: productAccounts.cogsAccountPublicId?.trim() ?? '',
    purchaseAccountPublicId: withOrgDefault(
      productAccounts.purchaseAccountPublicId,
      settings?.defaultPurchaseAccountPublicId,
    ),
    returnRevenueAccountPublicId: withOrgDefault(
      productAccounts.returnRevenueAccountPublicId,
      settings?.defaultSalesReturnAccountPublicId,
    ),
    returnPurchaseAccountPublicId: withOrgDefault(
      productAccounts.returnPurchaseAccountPublicId,
      settings?.defaultPurchaseReturnAccountPublicId,
    ),
  };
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
  const resolve = (formVal: string, settingKey: AccountingDefaultField | null): string | null => {
    const trimmed = formVal.trim();
    if (!trimmed) {
      return null;
    }
    if (settingKey) {
      const defaultTrimmed = settings?.[settingKey]?.trim() ?? '';
      if (defaultTrimmed && trimmed === defaultTrimmed) {
        return null;
      }
    }
    return trimmed;
  };

  return {
    inventoryAccountPublicId: resolve(form.inventoryAccountPublicId, null),
    revenueAccountPublicId: resolve(form.revenueAccountPublicId, 'defaultSalesRevenueAccountPublicId'),
    cogsAccountPublicId: resolve(form.cogsAccountPublicId, null),
    purchaseAccountPublicId: resolve(form.purchaseAccountPublicId, 'defaultPurchaseAccountPublicId'),
    returnRevenueAccountPublicId: resolve(
      form.returnRevenueAccountPublicId,
      'defaultSalesReturnAccountPublicId',
    ),
    returnPurchaseAccountPublicId: resolve(
      form.returnPurchaseAccountPublicId,
      'defaultPurchaseReturnAccountPublicId',
    ),
  };
}
