/** Matches `DocumentStatus` for count sessions (Draft / Posted). */
export const InventoryCountDocumentStatus = {
  Draft: 1,
  Posted: 4,
} as const;

export type InventoryCountDocumentStatusValue =
  (typeof InventoryCountDocumentStatus)[keyof typeof InventoryCountDocumentStatus];

export type InventoryCountLineUiStatus = 'pending' | 'match' | 'deficit' | 'surplus';

export interface InventoryCountSessionListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  warehousePublicId: string;
  warehouseCode: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  countDate: string;
  status: InventoryCountDocumentStatusValue;
  lineCount: number;
  enteredLineCount: number;
  progressPercent: number;
}

export interface InventoryCountSessionsSummaryDto {
  openSessions: number;
  sessionsStartedToday: number;
  overallCompletionPercent: number;
  lastPostedWarehousePublicId: string | null;
  lastPostedWarehouseNameAr: string | null;
  lastPostedWarehouseNameEn: string | null;
  lastPostedAt: string | null;
}

export interface InventoryCountSessionLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  batchPublicId: string | null;
  batchNo: string | null;
  systemQty: number;
  countedQty: number | null;
  differenceQty: number;
}

export interface InventoryCountSessionDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  warehousePublicId: string;
  warehouseCode: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  countDate: string;
  status: InventoryCountDocumentStatusValue;
  approvedAt: string | null;
  responsibleUserName: string | null;
  lines: InventoryCountSessionLineDto[];
}

export interface InventoryCountSessionsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  warehousePublicId?: string | null;
  status?: InventoryCountDocumentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export type InventoryCountSessionsSummaryQuery = Omit<
  InventoryCountSessionsListQuery,
  'pageNumber' | 'pageSize'
>;

export interface InventoryCountSessionCreatePayload {
  branchPublicId: string;
  warehousePublicId: string;
  nameAr: string;
  nameEn: string;
  countDate: string;
}

export interface InventoryCountSessionUpdatePayload {
  nameAr: string;
  nameEn: string;
  countDate: string;
}

export interface InventoryCountLineCreatePayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  batchPublicId?: string | null;
  /** When set, persisted on add line (otherwise null until PUT). */
  countedQty?: number | null;
}

export interface InventoryCountLineUpdatePayload {
  countedQty: number | null;
}

export function inventoryCountLineUiStatus(line: InventoryCountSessionLineDto): InventoryCountLineUiStatus {
  if (line.countedQty == null) {
    return 'pending';
  }
  const d = line.countedQty - line.systemQty;
  if (d === 0) {
    return 'match';
  }
  return d < 0 ? 'deficit' : 'surplus';
}
