export const FixedAssetStatus = {
  Draft: 1,
  Active: 2,
  UnderMaintenance: 3,
  Disposed: 4,
  FullyDepreciated: 5,
} as const;

export type FixedAssetStatusValue = (typeof FixedAssetStatus)[keyof typeof FixedAssetStatus];

export type { DepreciationMethodValue } from './asset-category.model';
export { DepreciationMethod } from './asset-category.model';

export interface FixedAssetsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  branchPublicId?: string | null;
  assetCategoryPublicId?: string | null;
  costCenterPublicId?: string | null;
  status?: FixedAssetStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface FixedAssetListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: FixedAssetStatusValue | string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  assetCategoryPublicId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  costCenterPublicId: string;
  costCenterNameAr: string;
  costCenterNameEn: string;
  acquisitionDate: string;
  acquisitionCost: number;
  accumulatedDepreciation: number;
  bookValue: number;
  custodianNameAr?: string | null;
  custodianNameEn?: string | null;
}

export interface AssetDepreciationHistoryItemDto {
  publicId: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  accumulatedAmountAfter: number;
  depreciationBatchPublicId?: string | null;
}

export interface AssetTransferHistoryItemDto {
  publicId: string;
  transferDate: string;
  fromBranchNameAr: string;
  fromBranchNameEn: string;
  toBranchNameAr: string;
  toBranchNameEn: string;
  reason?: string | null;
}

export interface AssetMaintenanceLinkDto {
  workOrderPublicId: string;
  documentNo: string;
  status: string;
}

export interface AssetJournalEntryLinkDto {
  publicId: string;
  documentNo: string;
  entryDate: string;
  entryType: string;
  amount?: number | null;
}

export interface FixedAssetAttachmentDto {
  publicId: string;
  fixedAssetPublicId: string;
  fileName: string;
  fileSize: number;
  uploadedAt?: string;
}

export interface FixedAssetDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: FixedAssetStatusValue | string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  assetCategoryPublicId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  costCenterPublicId: string;
  costCenterNameAr: string;
  costCenterNameEn: string;
  custodianEmployeePublicId?: string | null;
  custodianNameAr?: string | null;
  custodianNameEn?: string | null;
  acquisitionDate: string;
  acquisitionCost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  depreciationMethod: string;
  accumulatedDepreciation: number;
  bookValue: number;
  rowVersion?: string | null;
  purchaseInvoicePublicId?: string | null;
  purchaseInvoiceDocumentNo?: string | null;
  supplierNameAr?: string | null;
  supplierNameEn?: string | null;
  serialNumber?: string | null;
  depreciationHistory: AssetDepreciationHistoryItemDto[];
  transfers: AssetTransferHistoryItemDto[];
  maintenanceWorkOrders: AssetMaintenanceLinkDto[];
  journalEntries: AssetJournalEntryLinkDto[];
}

export interface FixedAssetCreatePayload {
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  costCenterPublicId: string;
  assetCategoryPublicId: string;
  acquisitionDate: string;
  acquisitionCost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  depreciationMethod?: number | null;
  custodianEmployeePublicId?: string | null;
}

export interface FixedAssetUpdatePayload extends FixedAssetCreatePayload {
  rowVersion?: string | null;
}

export interface TransferAssetPayload {
  toBranchPublicId: string;
  toCostCenterPublicId: string;
  transferDate: string;
  reason?: string | null;
  notes?: string | null;
  rowVersion?: string | null;
}

export interface DisposeAssetPayload {
  disposalDate: string;
  disposalAmount: number;
  proceedsAccountPublicId?: string | null;
  reason?: string | null;
  notes?: string | null;
  rowVersion?: string | null;
  idempotencyKey?: string | null;
}

export interface DisposeJournalPreviewLineDto {
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debit: number;
  credit: number;
}

export interface DisposeAssetPreviewDto {
  acquisitionCost: number;
  accumulatedDepreciation: number;
  bookValue: number;
  disposalAmount: number;
  gainLoss: number;
  requiresEarlyDisposalApproval: boolean;
  remainingUsefulLifeMonths: number;
  lines: DisposeJournalPreviewLineDto[];
}

export interface AssetDashboardDto {
  totalAssets: number;
  activeAssets: number;
  draftAssets: number;
  underMaintenanceAssets: number;
  fullyDepreciatedAssets: number;
  disposedAssets: number;
  totalAcquisitionCost: number;
  totalAccumulatedDepreciation: number;
  totalBookValue: number;
  byCategory: AssetDashboardCategorySliceDto[];
}

export interface AssetDashboardCategorySliceDto {
  categoryPublicId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  assetCount: number;
  bookValue: number;
}

export interface DepreciationPreviewDto {
  branchPublicId: string;
  accountingPeriodPublicId: string;
  periodStart: string;
  periodEnd: string;
  assetCount: number;
  totalAmount: number;
  totalActiveAssets: number;
  pendingAssetCount: number;
  periodBatchStatus: string;
  batchPublicId?: string | null;
  lines: DepreciationPreviewLineDto[];
}

export interface DepreciationPreviewLineDto {
  assetPublicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  amount: number;
  bookValue: number;
  depreciationMethod: string;
  depreciationRatePercent: number;
  netBookValue: number;
  isProcessed: boolean;
}

export interface AssetRegisterReportRowDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  status: string;
  categoryNameAr: string;
  categoryNameEn: string;
  costCenterNameAr: string;
  costCenterNameEn: string;
  acquisitionDate: string;
  acquisitionCost: number;
  accumulatedDepreciation: number;
  bookValue: number;
}
