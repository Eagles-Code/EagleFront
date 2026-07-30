import type { PagedResult } from '../models/api-response.model';
import {
  BarcodeType,
  BarcodeValueSource,
  ProductBarcodeKind,
  ProductType,
  ProductUnitRelationType,
} from '../models/product.model';
import type {
  ProductAccountsDto,
  ProductBarcodeDetailDto,
  ProductDetailDto,
  ProductListItemDto,
  ProductLookupItem,
  ProductPriceMovementDto,
  ProductPricingResultDto,
  ProductUnitConversionDetailDto,
  ProductUnitPriceDetailDto,
  ProductPriceKindValue,
  ProductPriceChangeSourceValue,
  ProductVariantDetailDto,
  ProductWarehouseLinkDto,
  BarcodeTypeValue,
  BarcodeValueSourceValue,
  ProductBarcodeKindValue,
  ProductTypeValue,
  ProductUnitRelationTypeValue,
} from '../models/product.model';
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
  return String(v);
}

function guid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = strNull(o, camel, pascal);
  if (!raw) {
    return null;
  }
  return normalizeGuidString(raw) || raw;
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

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function intEnum<T extends number>(
  o: Record<string, unknown>,
  camel: string,
  pascal: string,
  fallback: T,
  nameLookup?: Record<string, T>,
): T {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v as T;
  }
  if (typeof v === 'string') {
    const s = v.trim();
    const n = Number(s);
    if (Number.isFinite(n)) {
      return n as T;
    }
    if (nameLookup) {
      if (s in nameLookup) {
        return nameLookup[s]!;
      }
      const key = Object.keys(nameLookup).find((k) => k.toLowerCase() === s.toLowerCase());
      if (key) {
        return nameLookup[key]!;
      }
    }
  }
  return fallback;
}

export function normalizeProductListItem(raw: unknown): ProductListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    logoUrl: strNull(o, 'logoUrl', 'LogoUrl'),
    sku: strNull(o, 'sku', 'SKU') ?? strNull(o, 'sku', 'Sku'),
    barcode: strNull(o, 'barcode', 'Barcode'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    categoryPublicId: guid(o, 'categoryPublicId', 'CategoryPublicId'),
    categoryCode: strNull(o, 'categoryCode', 'CategoryCode'),
    categoryNameAr: strNull(o, 'categoryNameAr', 'CategoryNameAr'),
    categoryNameEn: strNull(o, 'categoryNameEn', 'CategoryNameEn'),
    brandPublicId: guid(o, 'brandPublicId', 'BrandPublicId'),
    brandCode: strNull(o, 'brandCode', 'BrandCode'),
    brandNameAr: strNull(o, 'brandNameAr', 'BrandNameAr'),
    brandNameEn: strNull(o, 'brandNameEn', 'BrandNameEn'),
    baseUnitPublicId: guid(o, 'baseUnitPublicId', 'BaseUnitPublicId'),
    baseUnitCode: strNull(o, 'baseUnitCode', 'BaseUnitCode'),
    baseUnitNameAr: strNull(o, 'baseUnitNameAr', 'BaseUnitNameAr'),
    baseUnitNameEn: strNull(o, 'baseUnitNameEn', 'BaseUnitNameEn'),
    productType: intEnum<ProductTypeValue>(o, 'productType', 'ProductType', ProductType.StockItem, ProductType),
    variantCount: num(o, 'variantCount', 'VariantCount', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
    purchasePrice: num(o, 'purchasePrice', 'PurchasePrice', 0),
    salePrice: num(o, 'salePrice', 'SalePrice', 0),
  };
}

export function normalizeProductDetail(raw: unknown): ProductDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const categoryPublicId = guid(o, 'categoryPublicId', 'CategoryPublicId') ?? '';
  const baseUnitPublicId = guid(o, 'baseUnitPublicId', 'BaseUnitPublicId') ?? '';
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    logoUrl: strNull(o, 'logoUrl', 'LogoUrl'),
    sku: strNull(o, 'sku', 'SKU') ?? strNull(o, 'sku', 'Sku'),
    barcode: strNull(o, 'barcode', 'Barcode'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    categoryPublicId,
    brandPublicId: guid(o, 'brandPublicId', 'BrandPublicId'),
    baseUnitPublicId,
    purchaseUnitPublicId: guid(o, 'purchaseUnitPublicId', 'PurchaseUnitPublicId'),
    salesUnitPublicId: guid(o, 'salesUnitPublicId', 'SalesUnitPublicId'),
    taxRatePublicId: guid(o, 'taxRatePublicId', 'TaxRatePublicId'),
    productType: intEnum<ProductTypeValue>(o, 'productType', 'ProductType', ProductType.StockItem, ProductType),
    trackInventory: bool(o, 'trackInventory', 'TrackInventory', true),
    allowNegativeStock: bool(o, 'allowNegativeStock', 'AllowNegativeStock', false),
    hasExpiry: bool(o, 'hasExpiry', 'HasExpiry', false),
    hasBatch: bool(o, 'hasBatch', 'HasBatch', false),
    hasSerial: bool(o, 'hasSerial', 'HasSerial', false),
    isVariantProduct: bool(o, 'isVariantProduct', 'IsVariantProduct', false),
    barcodeBehaviorType: intEnum<ProductBarcodeKindValue>(
      o,
      'barcodeBehaviorType',
      'BarcodeBehaviorType',
      ProductBarcodeKind.NormalScan,
      ProductBarcodeKind,
    ),
    defaultBarcodeType: intEnum<BarcodeTypeValue>(
      o,
      'defaultBarcodeType',
      'DefaultBarcodeType',
      BarcodeType.Local,
      BarcodeType,
    ),
    minStockQty: num(o, 'minStockQty', 'MinStockQty', 0),
    reorderQty: num(o, 'reorderQty', 'ReorderQty', 0),
    variantCount: num(o, 'variantCount', 'VariantCount', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
    currencyPublicId: guid(o, 'currencyPublicId', 'CurrencyPublicId') ?? '',
    purchasePrice: num(o, 'purchasePrice', 'PurchasePrice', 0),
    salePrice: num(o, 'salePrice', 'SalePrice', 0),
  };
}

export function normalizeProductLookupItem(raw: unknown): ProductLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    sku: strNull(o, 'sku', 'SKU') ?? strNull(o, 'sku', 'Sku'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePagedProductResult(raw: unknown): PagedResult<ProductListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProductListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeProductListItem(row)) : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeProductLookupList(raw: unknown): ProductLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeProductLookupItem(row));
}

export function extractCreatedPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return String(raw);
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid =
      str(o, 'publicId', 'PublicId') ||
      str(o, 'value', 'Value') ||
      str(o, 'id', 'Id') ||
      str(o, 'productPublicId', 'ProductPublicId');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
    const nested = o['data'] ?? o['Data'];
    if (nested !== undefined && nested !== raw) {
      return extractCreatedPublicId(nested);
    }
  }
  return '';
}

export function normalizeProductWarehouseLink(raw: unknown): ProductWarehouseLinkDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const warehousePublicId =
    guid(o, 'warehousePublicId', 'WarehousePublicId') ?? str(o, 'warehousePublicId', 'WarehousePublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    warehousePublicId: warehousePublicId ? normalizeGuidString(warehousePublicId) || warehousePublicId : '',
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode') || str(o, 'code', 'Code'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr') || str(o, 'nameAr', 'NameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn') || str(o, 'nameEn', 'NameEn'),
    locationAr: strNull(o, 'locationAr', 'LocationAr'),
    locationEn: strNull(o, 'locationEn', 'LocationEn'),
    availableQty: o['availableQty'] !== undefined || o['AvailableQty'] !== undefined
      ? num(o, 'availableQty', 'AvailableQty', 0)
      : null,
  };
}

export function normalizeProductWarehouseList(raw: unknown): ProductWarehouseLinkDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeProductWarehouseLink(row));
}

export function normalizeProductAccounts(raw: unknown): ProductAccountsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    inventoryAccountPublicId: guid(o, 'inventoryAccountPublicId', 'InventoryAccountPublicId'),
    revenueAccountPublicId: guid(o, 'revenueAccountPublicId', 'RevenueAccountPublicId'),
    cogsAccountPublicId: guid(o, 'cogsAccountPublicId', 'CogsAccountPublicId'),
    purchaseAccountPublicId: guid(o, 'purchaseAccountPublicId', 'PurchaseAccountPublicId'),
    returnRevenueAccountPublicId: guid(o, 'returnRevenueAccountPublicId', 'ReturnRevenueAccountPublicId'),
    returnPurchaseAccountPublicId: guid(o, 'returnPurchaseAccountPublicId', 'ReturnPurchaseAccountPublicId'),
  };
}

export function normalizeProductVariant(raw: unknown): ProductVariantDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    barcode: strNull(o, 'barcode', 'Barcode'),
    sku: strNull(o, 'sku', 'SKU') ?? strNull(o, 'sku', 'Sku'),
    size: strNull(o, 'size', 'Size'),
    color: strNull(o, 'color', 'Color'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePagedVariants(raw: unknown): PagedResult<ProductVariantDetailDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProductVariant(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeProductVariant(row)) : [];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeProductBarcode(raw: unknown): ProductBarcodeDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const vs = o['valueSource'] ?? o['ValueSource'];
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    unitPublicId: guid(o, 'unitPublicId', 'UnitPublicId'),
    barcode: str(o, 'barcode', 'Barcode'),
    barcodeType: intEnum<BarcodeTypeValue>(o, 'barcodeType', 'BarcodeType', BarcodeType.Local, BarcodeType),
    valueSource:
      vs === null || vs === undefined
        ? null
        : intEnum<BarcodeValueSourceValue>(
            o,
            'valueSource',
            'ValueSource',
            BarcodeValueSource.ProductOnly,
            BarcodeValueSource,
          ),
    isPrimary: bool(o, 'isPrimary', 'IsPrimary', false),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeProductBarcodeList(raw: unknown): ProductBarcodeDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeProductBarcode(row));
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeProductPricingResult(raw: unknown): ProductPricingResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    purchasePrice: num(o, 'purchasePrice', 'PurchasePrice', 0),
    salePrice: num(o, 'salePrice', 'SalePrice', 0),
    usesUnitOverride: bool(o, 'usesUnitOverride', 'UsesUnitOverride', false),
  };
}

export function normalizeProductUnitPrice(raw: unknown): ProductUnitPriceDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    unitPublicId: guid(o, 'unitPublicId', 'UnitPublicId') ?? '',
    unitCode: strNull(o, 'unitCode', 'UnitCode'),
    unitNameAr: strNull(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: strNull(o, 'unitNameEn', 'UnitNameEn'),
    purchasePrice: numNull(o, 'purchasePrice', 'PurchasePrice'),
    salePrice: numNull(o, 'salePrice', 'SalePrice'),
  };
}

export function normalizeProductUnitPriceList(raw: unknown): ProductUnitPriceDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeProductUnitPrice(row));
}

export function normalizeProductPriceMovement(raw: unknown): ProductPriceMovementDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    unitPublicId: guid(o, 'unitPublicId', 'UnitPublicId'),
    unitCode: strNull(o, 'unitCode', 'UnitCode'),
    priceKind: intEnum<ProductPriceKindValue>(o, 'priceKind', 'PriceKind', 1),
    oldPrice: num(o, 'oldPrice', 'OldPrice', 0),
    newPrice: num(o, 'newPrice', 'NewPrice', 0),
    changeSource: intEnum<ProductPriceChangeSourceValue>(o, 'changeSource', 'ChangeSource', 1),
    referenceEntityType: num(o, 'referenceEntityType', 'ReferenceEntityType', 0),
    referenceEntityId: num(o, 'referenceEntityId', 'ReferenceEntityId', 0),
    movementDate: str(o, 'movementDate', 'MovementDate'),
  };
}

export function normalizePagedProductPriceMovements(
  raw: unknown,
): PagedResult<ProductPriceMovementDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProductPriceMovement(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeProductPriceMovement(row)) : [];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeProductUnitConversion(raw: unknown): ProductUnitConversionDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    fromUnitPublicId: guid(o, 'fromUnitPublicId', 'FromUnitPublicId') ?? '',
    toUnitPublicId: guid(o, 'toUnitPublicId', 'ToUnitPublicId') ?? '',
    fromUnitCode: strNull(o, 'fromUnitCode', 'FromUnitCode'),
    fromUnitNameAr: strNull(o, 'fromUnitNameAr', 'FromUnitNameAr'),
    fromUnitNameEn: strNull(o, 'fromUnitNameEn', 'FromUnitNameEn'),
    toUnitCode: strNull(o, 'toUnitCode', 'ToUnitCode'),
    toUnitNameAr: strNull(o, 'toUnitNameAr', 'ToUnitNameAr'),
    toUnitNameEn: strNull(o, 'toUnitNameEn', 'ToUnitNameEn'),
    factor: num(o, 'factor', 'Factor', 1),
    relationType: intEnum<ProductUnitRelationTypeValue>(
      o,
      'relationType',
      'RelationType',
      ProductUnitRelationType.Base,
      ProductUnitRelationType,
    ),
  };
}

export function normalizeProductUnitConversionList(raw: unknown): ProductUnitConversionDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeProductUnitConversion(row));
}

export function normalizePagedProductUnitConversions(
  raw: unknown,
): PagedResult<ProductUnitConversionDetailDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProductUnitConversion(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeProductUnitConversion(row)) : [];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}
