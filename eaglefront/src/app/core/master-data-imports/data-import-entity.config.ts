import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export type DataImportEntityRoute =
  | 'categories'
  | 'units'
  | 'products'
  | 'partners'
  | 'safes'
  | 'bank-accounts'
  | 'electronic-wallets';

export interface DataImportEntityConfig {
  route: DataImportEntityRoute;
  createPermission: string;
  titleKey: string;
  wizardDescriptionKey: string;
  reviewDescriptionKey: string;
  orderHint: number;
  displayFieldKeys: readonly string[];
}

export const DATA_IMPORT_ENTITIES: readonly DataImportEntityConfig[] = [
  {
    route: 'units',
    createPermission: buildEaglePermissionCode('catalog.unit', 'Create'),
    titleKey: 'dataImport.entities.units',
    wizardDescriptionKey: 'dataImport.unitsWizardDescription',
    reviewDescriptionKey: 'dataImport.unitsReviewDescription',
    orderHint: 1,
    displayFieldKeys: ['nameAr', 'nameEn'],
  },
  {
    route: 'categories',
    createPermission: buildEaglePermissionCode('catalog.category', 'Create'),
    titleKey: 'dataImport.entities.categories',
    wizardDescriptionKey: 'dataImport.categoriesWizardDescription',
    reviewDescriptionKey: 'dataImport.categoriesReviewDescription',
    orderHint: 2,
    displayFieldKeys: ['parentNameAr', 'nameAr', 'nameEn', 'displayOrder'],
  },
  {
    route: 'products',
    createPermission: buildEaglePermissionCode('catalog.product', 'Create'),
    titleKey: 'dataImport.entities.products',
    wizardDescriptionKey: 'dataImport.productsWizardDescription',
    reviewDescriptionKey: 'dataImport.productsReviewDescription',
    orderHint: 3,
    displayFieldKeys: [
      'nameAr',
      'nameEn',
      'categoryNameAr',
      'baseUnitNameAr',
      'productType',
      'currencyNameAr',
      'purchasePrice',
      'salePrice',
      'trackInventory',
      'barcode',
      'barcodeBehaviorType',
      'defaultBarcodeType',
      'hasSerial',
    ],
  },
  {
    route: 'partners',
    createPermission: buildEaglePermissionCode('partners.partner', 'Create'),
    titleKey: 'dataImport.entities.partners',
    wizardDescriptionKey: 'dataImport.partnersWizardDescription',
    reviewDescriptionKey: 'dataImport.partnersReviewDescription',
    orderHint: 4,
    displayFieldKeys: [
      'partnerType',
      'nameAr',
      'nameEn',
      'countryNameAr',
      'creditLimit',
      'openingBalance',
      'openingBalanceType',
      'openingBalanceDate',
    ],
  },
  {
    route: 'safes',
    createPermission: buildEaglePermissionCode('treasury.safe', 'Create'),
    titleKey: 'dataImport.entities.safes',
    wizardDescriptionKey: 'dataImport.safesWizardDescription',
    reviewDescriptionKey: 'dataImport.safesReviewDescription',
    orderHint: 5,
    displayFieldKeys: ['branchNameAr', 'nameAr', 'nameEn', 'currencyNameAr', 'openingBalance', 'isMain'],
  },
  {
    route: 'bank-accounts',
    createPermission: buildEaglePermissionCode('treasury.bank', 'Create'),
    titleKey: 'dataImport.entities.bankAccounts',
    wizardDescriptionKey: 'dataImport.bankAccountsWizardDescription',
    reviewDescriptionKey: 'dataImport.bankAccountsReviewDescription',
    orderHint: 6,
    displayFieldKeys: ['nameAr', 'nameEn', 'currencyNameAr', 'openingBalance'],
  },
  {
    route: 'electronic-wallets',
    createPermission: buildEaglePermissionCode('treasury.bank', 'Create'),
    titleKey: 'dataImport.entities.electronicWallets',
    wizardDescriptionKey: 'dataImport.electronicWalletsWizardDescription',
    reviewDescriptionKey: 'dataImport.electronicWalletsReviewDescription',
    orderHint: 7,
    displayFieldKeys: ['nameAr', 'nameEn', 'currencyNameAr', 'openingBalance'],
  },
];

export function getDataImportEntityConfig(route: string | null | undefined): DataImportEntityConfig | null {
  if (!route?.trim()) {
    return null;
  }
  return DATA_IMPORT_ENTITIES.find((e) => e.route === route.trim()) ?? null;
}
