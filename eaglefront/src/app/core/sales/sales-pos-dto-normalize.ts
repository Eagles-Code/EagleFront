import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  PosBarcodeSourceTypeValue,
  PosShiftListItemDto,
  ProductSaleScanResultDto,
  SalesLineAvailableQtyDto,
  SalesPosShiftDto,
  ShiftStatusValue,
} from './sales-pos.model';
import { PosBarcodeSourceType, ShiftStatus } from './sales-pos.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return '';
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return defaultValue;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return defaultValue;
  if (typeof v === 'boolean') return v;
  return String(v).toLowerCase() === 'true';
}

const SHIFT_STATUS: Record<string, ShiftStatusValue> = {
  Open: ShiftStatus.Open,
  Closed: ShiftStatus.Closed,
  Reconciled: ShiftStatus.Reconciled,
};

const BARCODE_SOURCE: Record<string, PosBarcodeSourceTypeValue> = {
  Standard: PosBarcodeSourceType.Standard,
  Scale: PosBarcodeSourceType.Scale,
};

export function normalizeSalesPosShift(raw: unknown): SalesPosShiftDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    safePublicId:
      normalizeGuidString(str(o, 'safePublicId', 'SafePublicId')) || str(o, 'safePublicId', 'SafePublicId'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), SHIFT_STATUS, ShiftStatus.Open),
    openedAt: str(o, 'openedAt', 'OpenedAt'),
    openingBalance: num(o, 'openingBalance', 'OpeningBalance', 0),
    closedAt: strNull(o, 'closedAt', 'ClosedAt'),
  };
}

export function normalizePosShiftListItem(raw: unknown): PosShiftListItemDto {
  const base = normalizeSalesPosShift(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (camel: string, pascal: string) => String(o[camel] ?? o[pascal] ?? '');
  return {
    ...base,
    cashierNameAr: str('cashierNameAr', 'CashierNameAr'),
    cashierNameEn: str('cashierNameEn', 'CashierNameEn'),
  };
}

export function normalizePagedPosShiftResult(raw: unknown): PagedResult<PosShiftListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'] ?? [];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map((row) => normalizePosShiftListItem(row)) : [];
  const totalCount = Number(o['totalCount'] ?? o['TotalCount'] ?? items.length);
  const pageNumber = Number(o['pageNumber'] ?? o['PageNumber'] ?? 1);
  const pageSize = Number(o['pageSize'] ?? o['PageSize'] ?? (items.length || 20));
  const totalPages = Math.max(1, Math.ceil((Number.isFinite(totalCount) ? totalCount : items.length) / pageSize));
  return {
    items,
    totalCount: Number.isFinite(totalCount) ? totalCount : items.length,
    pageNumber: Number.isFinite(pageNumber) ? pageNumber : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 20,
    totalPages,
  };
}

export function normalizeProductSaleScanResult(raw: unknown): ProductSaleScanResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  return {
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    defaultUnitPublicId:
      normalizeGuidString(str(o, 'defaultUnitPublicId', 'DefaultUnitPublicId')) ||
      str(o, 'defaultUnitPublicId', 'DefaultUnitPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    trackInventory: bool(o, 'trackInventory', 'TrackInventory'),
    isLinkedToWarehouse: bool(o, 'isLinkedToWarehouse', 'IsLinkedToWarehouse'),
    requiresVariantSelection: bool(o, 'requiresVariantSelection', 'RequiresVariantSelection'),
    availableQtyInDefaultUnit: numNull(o, 'availableQtyInDefaultUnit', 'AvailableQtyInDefaultUnit'),
    availableBaseQty: numNull(o, 'availableBaseQty', 'AvailableBaseQty'),
    barcodeSourceType: parseApiEnum(
      pickField(o, 'barcodeSourceType', 'BarcodeSourceType'),
      BARCODE_SOURCE,
      PosBarcodeSourceType.Standard,
    ),
    parsedEmbeddedValue: numNull(o, 'parsedEmbeddedValue', 'ParsedEmbeddedValue'),
    parsedEmbeddedValueType: strNull(o, 'parsedEmbeddedValueType', 'ParsedEmbeddedValueType'),
  };
}

export function normalizeSalesLineAvailableQty(raw: unknown): SalesLineAvailableQtyDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    trackInventory: bool(o, 'trackInventory', 'TrackInventory'),
    availableQtyInUnit: num(o, 'availableQtyInUnit', 'AvailableQtyInUnit', 0),
  };
}
