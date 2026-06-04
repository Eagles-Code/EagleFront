/** ProductType — `POST/PUT /api/products` */
export const ProductType = {
  StockItem: 1,
  Service: 2,
  RawMaterial: 3,
  FinishedGood: 4,
  Consumable: 5,
  Asset: 6,
} as const;
export type ProductTypeValue = (typeof ProductType)[keyof typeof ProductType];

/** ProductBarcodeKind */
export const ProductBarcodeKind = {
  NormalScan: 1,
  ScaleWeighted: 2,
  PriceEmbedded: 3,
  BatchEmbedded: 4,
  ExpiryEmbedded: 5,
  None: 6,
} as const;
export type ProductBarcodeKindValue = (typeof ProductBarcodeKind)[keyof typeof ProductBarcodeKind];

/** BarcodeType */
export const BarcodeType = {
  Gs1: 1,
  Local: 2,
} as const;
export type BarcodeTypeValue = (typeof BarcodeType)[keyof typeof BarcodeType];

/** BarcodeValueSource */
export const BarcodeValueSource = {
  ProductOnly: 1,
  ProductAndWeight: 2,
  ProductAndPrice: 3,
  ProductAndQuantity: 4,
  ProductAndBatch: 5,
} as const;
export type BarcodeValueSourceValue = (typeof BarcodeValueSource)[keyof typeof BarcodeValueSource];

/** ProductUnitRelationType */
export const ProductUnitRelationType = {
  Base: 1,
  Larger: 2,
  Smaller: 3,
} as const;
export type ProductUnitRelationTypeValue =
  (typeof ProductUnitRelationType)[keyof typeof ProductUnitRelationType];

/** `GET /api/products` row */
export interface ProductListItemDto {
  publicId: string;
  code: string;
  logoUrl: string | null;
  sku: string | null;
  barcode: string | null;
  nameAr: string;
  nameEn: string;
  categoryPublicId: string | null;
  categoryCode: string | null;
  categoryNameAr: string | null;
  categoryNameEn: string | null;
  brandPublicId: string | null;
  brandCode: string | null;
  brandNameAr: string | null;
  brandNameEn: string | null;
  baseUnitPublicId: string | null;
  baseUnitCode: string | null;
  baseUnitNameAr: string | null;
  baseUnitNameEn: string | null;
  productType: ProductTypeValue;
  variantCount: number;
  isActive: boolean;
  purchasePrice: number;
  salePrice: number;
}

/** `GET /api/products/{publicId}` */
export interface ProductDetailDto {
  publicId: string;
  code: string;
  logoUrl: string | null;
  sku: string | null;
  barcode: string | null;
  nameAr: string;
  nameEn: string;
  categoryPublicId: string;
  brandPublicId: string | null;
  baseUnitPublicId: string;
  purchaseUnitPublicId: string | null;
  salesUnitPublicId: string | null;
  taxRatePublicId: string | null;
  productType: ProductTypeValue;
  trackInventory: boolean;
  allowNegativeStock: boolean;
  hasExpiry: boolean;
  hasBatch: boolean;
  hasSerial: boolean;
  isVariantProduct: boolean;
  barcodeBehaviorType: ProductBarcodeKindValue;
  defaultBarcodeType: BarcodeTypeValue;
  minStockQty: number;
  reorderQty: number;
  variantCount: number;
  isActive: boolean;
  currencyPublicId: string;
  purchasePrice: number;
  salePrice: number;
}

/** `GET /api/products/lookup` */
export interface ProductLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  sku: string | null;
  isActive: boolean;
}

export interface ProductsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
  categoryPublicId?: string | null;
  includeSubcategoriesOfCategory?: boolean;
  brandPublicId?: string | null;
}

export interface ProductsLookupQuery {
  includeInactive?: boolean;
  categoryPublicId?: string | null;
  includeSubcategoriesOfCategory?: boolean;
  brandPublicId?: string | null;
}

export interface ProductCreatePayload {
  sku?: string | null;
  barcode?: string | null;
  nameAr: string;
  nameEn: string;
  categoryPublicId: string;
  brandPublicId?: string | null;
  baseUnitPublicId: string;
  purchaseUnitPublicId?: string | null;
  salesUnitPublicId?: string | null;
  taxRatePublicId?: string | null;
  productType?: ProductTypeValue;
  trackInventory?: boolean;
  allowNegativeStock?: boolean;
  hasExpiry?: boolean;
  hasBatch?: boolean;
  hasSerial?: boolean;
  isVariantProduct?: boolean;
  barcodeBehaviorType?: ProductBarcodeKindValue;
  defaultBarcodeType?: BarcodeTypeValue;
  minStockQty?: number;
  reorderQty?: number;
  logoImage?: File | null;
  currencyPublicId: string;
  purchasePrice: number;
  salePrice: number;
}

export interface ProductUpdatePayload extends ProductCreatePayload {
  code: string;
  isActive: boolean;
}

/** Linked warehouse row */
export interface ProductWarehouseLinkDto {
  publicId: string;
  warehousePublicId: string;
  warehouseCode: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  locationAr: string | null;
  locationEn: string | null;
  availableQty: number | null;
}

export interface ProductAccountsDto {
  inventoryAccountPublicId: string | null;
  revenueAccountPublicId: string | null;
  cogsAccountPublicId: string | null;
  purchaseAccountPublicId: string | null;
  returnRevenueAccountPublicId: string | null;
  returnPurchaseAccountPublicId: string | null;
}

export interface ProductAccountsUpsertPayload {
  inventoryAccountPublicId?: string | null;
  revenueAccountPublicId?: string | null;
  cogsAccountPublicId?: string | null;
  purchaseAccountPublicId?: string | null;
  returnRevenueAccountPublicId?: string | null;
  returnPurchaseAccountPublicId?: string | null;
}

/** Variant */
export interface ProductVariantDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  barcode: string | null;
  sku: string | null;
  size: string | null;
  color: string | null;
  isActive: boolean;
}

export interface ProductVariantCreatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  barcode?: string | null;
  sku?: string | null;
  size?: string | null;
  color?: string | null;
}

export interface ProductVariantUpdatePayload extends ProductVariantCreatePayload {
  isActive: boolean;
}

export interface ProductVariantsListQuery {
  pageNumber: number;
  pageSize: number;
  includeInactive?: boolean;
}

/** Barcode */
export interface ProductBarcodeDetailDto {
  publicId: string;
  unitPublicId: string | null;
  barcode: string;
  barcodeType: BarcodeTypeValue;
  valueSource: BarcodeValueSourceValue | null;
  isPrimary: boolean;
  isActive: boolean;
}

export interface ProductBarcodeCreatePayload {
  unitPublicId?: string | null;
  barcode: string;
  barcodeType?: BarcodeTypeValue;
  valueSource?: BarcodeValueSourceValue | null;
  isPrimary?: boolean;
}

export interface ProductBarcodeUpdatePayload extends ProductBarcodeCreatePayload {
  isActive: boolean;
}

/** `GET /api/products/{id}/pricing` */
export interface ProductPricingResultDto {
  purchasePrice: number;
  salePrice: number;
  usesUnitOverride: boolean;
}

/** `GET /api/products/{id}/unit-prices` row */
export interface ProductUnitPriceDetailDto {
  publicId: string;
  unitPublicId: string;
  unitCode: string | null;
  unitNameAr: string | null;
  unitNameEn: string | null;
  purchasePrice: number | null;
  salePrice: number | null;
}

export interface ProductUnitPriceUpsertPayload {
  unitPublicId: string;
  purchasePrice: number | null;
  salePrice: number | null;
}

/** ProductPriceKind */
export const ProductPriceKind = {
  Purchase: 1,
  Sale: 2,
} as const;
export type ProductPriceKindValue = (typeof ProductPriceKind)[keyof typeof ProductPriceKind];

/** ProductPriceChangeSource */
export const ProductPriceChangeSource = {
  Manual: 1,
  PurchaseInvoice: 2,
  PurchaseReturn: 3,
} as const;
export type ProductPriceChangeSourceValue =
  (typeof ProductPriceChangeSource)[keyof typeof ProductPriceChangeSource];

/** `GET /api/products/{id}/price-movements` row */
export interface ProductPriceMovementDto {
  publicId: string;
  unitPublicId: string | null;
  unitCode: string | null;
  priceKind: ProductPriceKindValue;
  oldPrice: number;
  newPrice: number;
  changeSource: ProductPriceChangeSourceValue;
  referenceEntityType: number;
  referenceEntityId: number;
  movementDate: string;
}

export interface ProductPriceMovementsQuery {
  pageNumber: number;
  pageSize: number;
}

/** Unit conversion */
export interface ProductUnitConversionDetailDto {
  publicId: string;
  fromUnitPublicId: string;
  toUnitPublicId: string;
  fromUnitCode: string | null;
  fromUnitNameAr: string | null;
  fromUnitNameEn: string | null;
  toUnitCode: string | null;
  toUnitNameAr: string | null;
  toUnitNameEn: string | null;
  factor: number;
  relationType: ProductUnitRelationTypeValue;
}

export interface ProductUnitConversionCreatePayload {
  fromUnitPublicId: string;
  toUnitPublicId: string;
  factor: number;
  relationType?: ProductUnitRelationTypeValue;
}

export interface ProductUnitConversionUpdatePayload extends ProductUnitConversionCreatePayload {}
