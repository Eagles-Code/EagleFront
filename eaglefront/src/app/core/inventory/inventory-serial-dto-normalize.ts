import type { PagedResult } from '../models/api-response.model';
import { pickField, tryParseApiEnum } from '../api/parse-api-enum';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { INVENTORY_REFERENCE_ENTITY_TYPE_BY_NAME } from './inventory-movement-enum-maps';
import { InventoryMovementType } from './inventory-movement.model';
import {
  InventorySerialStatus,
  type InventorySerialListItemDto,
  type InventorySerialStatusValue,
  type SerialInventoryTimelineItemDto,
} from './inventory-serial.model';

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

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

const STATUS_NAME_MAP: Record<string, InventorySerialStatusValue> = {
  instock: InventorySerialStatus.InStock,
  sold: InventorySerialStatus.Sold,
  returnedforservice: InventorySerialStatus.ReturnedForService,
  scrapped: InventorySerialStatus.Scrapped,
  damaged: InventorySerialStatus.Scrapped,
};

export function normalizeInventorySerialStatus(raw: unknown): InventorySerialStatusValue {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = Math.trunc(raw);
    if (n >= 1 && n <= 4) {
      return n as InventorySerialStatusValue;
    }
  }
  const key = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  return STATUS_NAME_MAP[key] ?? InventorySerialStatus.InStock;
}

export function inventorySerialStatusLabelKey(status: InventorySerialStatusValue): string {
  switch (status) {
    case InventorySerialStatus.Sold:
      return 'inventorySerialManagement.statusSold';
    case InventorySerialStatus.ReturnedForService:
      return 'inventorySerialManagement.statusReturnedForService';
    case InventorySerialStatus.Scrapped:
      return 'inventorySerialManagement.statusScrapped';
    case InventorySerialStatus.InStock:
    default:
      return 'inventorySerialManagement.statusInStock';
  }
}

function normalizeLastMovementType(raw: unknown): InventoryMovementType | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = Math.trunc(raw);
    if (n >= 1 && n <= 14) {
      return n as InventoryMovementType;
    }
  }
  const key = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  const byName: Record<string, InventoryMovementType> = {
    openingbalance: InventoryMovementType.OpeningBalance,
    purchase: InventoryMovementType.Purchase,
    purchasereturn: InventoryMovementType.PurchaseReturn,
    sale: InventoryMovementType.Sale,
    salesreturn: InventoryMovementType.SalesReturn,
    transferin: InventoryMovementType.TransferIn,
    transferout: InventoryMovementType.TransferOut,
    adjustmentincrease: InventoryMovementType.AdjustmentIncrease,
    adjustmentdecrease: InventoryMovementType.AdjustmentDecrease,
    inventorycountadjustment: InventoryMovementType.InventoryCountAdjustment,
    damage: InventoryMovementType.Damage,
    expiry: InventoryMovementType.Expiry,
    production: InventoryMovementType.Production,
    consumption: InventoryMovementType.Consumption,
  };
  return byName[key] ?? null;
}

/** User-facing status from ledger status + last movement (transfer must not show as sold). */
export function inventorySerialDisplayLabelKey(
  status: InventorySerialStatusValue,
  lastMovementType: InventoryMovementType | null | undefined,
): string {
  if (lastMovementType != null) {
    switch (lastMovementType) {
      case InventoryMovementType.TransferIn:
      case InventoryMovementType.TransferOut:
        return 'inventorySerialManagement.statusTransferred';
      case InventoryMovementType.Sale:
      case InventoryMovementType.Consumption:
        return 'inventorySerialManagement.statusSold';
      case InventoryMovementType.Damage:
      case InventoryMovementType.Expiry:
        return 'inventorySerialManagement.statusScrapped';
      case InventoryMovementType.SalesReturn:
      case InventoryMovementType.Purchase:
      case InventoryMovementType.OpeningBalance:
      case InventoryMovementType.AdjustmentIncrease:
      case InventoryMovementType.Production:
        return 'inventorySerialManagement.statusInStock';
      default:
        break;
    }
  }
  return inventorySerialStatusLabelKey(status);
}

export function inventorySerialDisplayChipKind(
  status: InventorySerialStatusValue,
  lastMovementType: InventoryMovementType | null | undefined,
): 'stock' | 'sold' | 'damaged' | 'transit' {
  const labelKey = inventorySerialDisplayLabelKey(status, lastMovementType);
  switch (labelKey) {
    case 'inventorySerialManagement.statusSold':
      return 'sold';
    case 'inventorySerialManagement.statusScrapped':
      return 'damaged';
    case 'inventorySerialManagement.statusTransferred':
      return 'transit';
    default:
      return 'stock';
  }
}

export function normalizeInventorySerialListItem(raw: unknown): InventorySerialListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    serialNo: str(o, 'serialNo', 'SerialNo'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    warehouseNameAr: strNull(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: strNull(o, 'warehouseNameEn', 'WarehouseNameEn'),
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: strNull(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: strNull(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    productVariantCode: strNull(o, 'productVariantCode', 'ProductVariantCode'),
    status: normalizeInventorySerialStatus(o['status'] ?? o['Status']),
    lastMovementAt: strNull(o, 'lastMovementAt', 'LastMovementAt'),
    lastMovementType: normalizeLastMovementType(o['lastMovementType'] ?? o['LastMovementType']),
  };
}

export function normalizePagedInventorySerialResult(
  raw: unknown,
): PagedResult<InventorySerialListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeInventorySerialListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeInventorySerialListItem(row)) : [];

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

function strValue(v: unknown, fallback = ''): string {
  if (typeof v === 'string') {
    return v;
  }
  if (v == null) {
    return fallback;
  }
  return String(v);
}

function normalizeReferenceEntityType(raw: unknown): number | null {
  const parsed = tryParseApiEnum(raw, INVENTORY_REFERENCE_ENTITY_TYPE_BY_NAME);
  if (parsed !== null) {
    return parsed;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = Math.trunc(raw);
    return n > 0 ? n : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) {
      return Math.trunc(n);
    }
  }
  return null;
}

export function normalizeSerialTimeline(raw: unknown): SerialInventoryTimelineItemDto[] {
  const list = (raw ?? []) as unknown[];
  return list.map((item) => {
    const r = (item ?? {}) as Record<string, unknown>;
    const referencePublicIdRaw = strNull(r, 'referencePublicId', 'ReferencePublicId');
    return {
      occurredAt: strValue(r['occurredAt'] ?? r['OccurredAt']),
      eventType: strValue(r['eventType'] ?? r['EventType']),
      titleAr: strValue(r['titleAr'] ?? r['TitleAr']),
      titleEn: strValue(r['titleEn'] ?? r['TitleEn']),
      documentNo: (r['documentNo'] ?? r['DocumentNo']) as string | null | undefined,
      referencePublicId: referencePublicIdRaw
        ? normalizeGuidString(referencePublicIdRaw) || referencePublicIdRaw
        : null,
      serialStatus: normalizeOptionalInt(r['serialStatus'] ?? r['SerialStatus']),
      movementType: normalizeLastMovementType(pickField(r, 'movementType', 'MovementType')),
      referenceEntityType: normalizeReferenceEntityType(
        pickField(r, 'referenceEntityType', 'ReferenceEntityType'),
      ),
      warehouseNameAr: strNull(r, 'warehouseNameAr', 'WarehouseNameAr'),
      warehouseNameEn: strNull(r, 'warehouseNameEn', 'WarehouseNameEn'),
    };
  });
}

function normalizeOptionalInt(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.trunc(raw);
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}
