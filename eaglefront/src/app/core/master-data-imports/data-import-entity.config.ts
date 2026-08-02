import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export type DataImportEntityRoute =
  | 'categories'
  | 'units'
  | 'products'
  | 'partners'
  | 'safes'
  | 'bank-accounts'
  | 'electronic-wallets';

export interface DataImportEntityGuide {
  introKey: string;
  prerequisiteKeys?: readonly string[];
  columnKeys: readonly string[];
  noteKeys?: readonly string[];
}

export interface DataImportEntityConfig {
  route: DataImportEntityRoute;
  createPermission: string;
  titleKey: string;
  wizardDescriptionKey: string;
  reviewDescriptionKey: string;
  orderHint: number;
  displayFieldKeys: readonly string[];
  guide: DataImportEntityGuide;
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
    guide: {
      introKey: 'dataImport.guides.units.intro',
      columnKeys: [
        'dataImport.guides.units.colNameAr',
        'dataImport.guides.units.colNameEn',
      ],
      noteKeys: [
        'dataImport.guides.units.noteDuplicate',
        'dataImport.guides.units.noteFirst',
      ],
    },
  },
  {
    route: 'categories',
    createPermission: buildEaglePermissionCode('catalog.category', 'Create'),
    titleKey: 'dataImport.entities.categories',
    wizardDescriptionKey: 'dataImport.categoriesWizardDescription',
    reviewDescriptionKey: 'dataImport.categoriesReviewDescription',
    orderHint: 2,
    displayFieldKeys: ['parentNameAr', 'nameAr', 'nameEn', 'displayOrder'],
    guide: {
      introKey: 'dataImport.guides.categories.intro',
      columnKeys: [
        'dataImport.guides.categories.colParent',
        'dataImport.guides.categories.colNameAr',
        'dataImport.guides.categories.colNameEn',
        'dataImport.guides.categories.colOrder',
      ],
      noteKeys: [
        'dataImport.guides.categories.noteParent',
        'dataImport.guides.categories.noteOrder',
      ],
    },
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
    guide: {
      introKey: 'dataImport.guides.products.intro',
      prerequisiteKeys: [
        'dataImport.guides.products.prereqUnits',
        'dataImport.guides.products.prereqCategories',
        'dataImport.guides.products.prereqCurrency',
      ],
      columnKeys: [
        'dataImport.guides.products.colNameAr',
        'dataImport.guides.products.colNameEn',
        'dataImport.guides.products.colCategory',
        'dataImport.guides.products.colUnit',
        'dataImport.guides.products.colProductType',
        'dataImport.guides.products.colCurrency',
        'dataImport.guides.products.colPurchasePrice',
        'dataImport.guides.products.colSalePrice',
        'dataImport.guides.products.colTrackInventory',
        'dataImport.guides.products.colBarcode',
        'dataImport.guides.products.colBarcodeBehavior',
        'dataImport.guides.products.colBarcodeType',
        'dataImport.guides.products.colHasSerial',
      ],
      noteKeys: [
        'dataImport.guides.products.noteRefs',
        'dataImport.guides.products.noteAccounts',
        'dataImport.guides.products.noteBarcodeBehavior',
        'dataImport.guides.products.noteSerial',
      ],
    },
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
    guide: {
      introKey: 'dataImport.guides.partners.intro',
      prerequisiteKeys: ['dataImport.guides.partners.prereqCountry'],
      columnKeys: [
        'dataImport.guides.partners.colType',
        'dataImport.guides.partners.colNameAr',
        'dataImport.guides.partners.colNameEn',
        'dataImport.guides.partners.colCountry',
        'dataImport.guides.partners.colCreditLimit',
        'dataImport.guides.partners.colOpeningBalance',
        'dataImport.guides.partners.colBalanceType',
        'dataImport.guides.partners.colBalanceDate',
      ],
      noteKeys: [
        'dataImport.guides.partners.noteBoth',
        'dataImport.guides.partners.noteOpening',
      ],
    },
  },
  {
    route: 'safes',
    createPermission: buildEaglePermissionCode('treasury.safe', 'Create'),
    titleKey: 'dataImport.entities.safes',
    wizardDescriptionKey: 'dataImport.safesWizardDescription',
    reviewDescriptionKey: 'dataImport.safesReviewDescription',
    orderHint: 5,
    displayFieldKeys: ['branchNameAr', 'nameAr', 'nameEn', 'currencyNameAr', 'openingBalance', 'isMain'],
    guide: {
      introKey: 'dataImport.guides.safes.intro',
      prerequisiteKeys: [
        'dataImport.guides.safes.prereqBranch',
        'dataImport.guides.safes.prereqCurrency',
      ],
      columnKeys: [
        'dataImport.guides.safes.colBranch',
        'dataImport.guides.safes.colNameAr',
        'dataImport.guides.safes.colNameEn',
        'dataImport.guides.safes.colCurrency',
        'dataImport.guides.safes.colOpeningBalance',
        'dataImport.guides.safes.colIsMain',
      ],
      noteKeys: ['dataImport.guides.safes.noteOpening'],
    },
  },
  {
    route: 'bank-accounts',
    createPermission: buildEaglePermissionCode('treasury.bank', 'Create'),
    titleKey: 'dataImport.entities.bankAccounts',
    wizardDescriptionKey: 'dataImport.bankAccountsWizardDescription',
    reviewDescriptionKey: 'dataImport.bankAccountsReviewDescription',
    orderHint: 6,
    displayFieldKeys: ['nameAr', 'nameEn', 'currencyNameAr', 'openingBalance'],
    guide: {
      introKey: 'dataImport.guides.bankAccounts.intro',
      prerequisiteKeys: ['dataImport.guides.bankAccounts.prereqCurrency'],
      columnKeys: [
        'dataImport.guides.bankAccounts.colNameAr',
        'dataImport.guides.bankAccounts.colNameEn',
        'dataImport.guides.bankAccounts.colCurrency',
        'dataImport.guides.bankAccounts.colOpeningBalance',
      ],
      noteKeys: ['dataImport.guides.bankAccounts.noteOpening'],
    },
  },
  {
    route: 'electronic-wallets',
    createPermission: buildEaglePermissionCode('treasury.bank', 'Create'),
    titleKey: 'dataImport.entities.electronicWallets',
    wizardDescriptionKey: 'dataImport.electronicWalletsWizardDescription',
    reviewDescriptionKey: 'dataImport.electronicWalletsReviewDescription',
    orderHint: 7,
    displayFieldKeys: ['nameAr', 'nameEn', 'currencyNameAr', 'openingBalance'],
    guide: {
      introKey: 'dataImport.guides.electronicWallets.intro',
      prerequisiteKeys: ['dataImport.guides.electronicWallets.prereqCurrency'],
      columnKeys: [
        'dataImport.guides.electronicWallets.colNameAr',
        'dataImport.guides.electronicWallets.colNameEn',
        'dataImport.guides.electronicWallets.colCurrency',
        'dataImport.guides.electronicWallets.colOpeningBalance',
      ],
      noteKeys: ['dataImport.guides.electronicWallets.noteOpening'],
    },
  },
];

export function getDataImportEntityConfig(route: string | null | undefined): DataImportEntityConfig | null {
  if (!route?.trim()) {
    return null;
  }
  return DATA_IMPORT_ENTITIES.find((e) => e.route === route.trim()) ?? null;
}
