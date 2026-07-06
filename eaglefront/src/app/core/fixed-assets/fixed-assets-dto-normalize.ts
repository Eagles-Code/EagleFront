import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  AssetDashboardCategorySliceDto,
  AssetDashboardDto,
  AssetDepreciationHistoryItemDto,
  AssetJournalEntryLinkDto,
  AssetMaintenanceLinkDto,
  AssetRegisterReportRowDto,
  AssetTransferHistoryItemDto,
  DepreciationPreviewDto,
  DepreciationPreviewLineDto,
  DisposeAssetPreviewDto,
  DisposeJournalPreviewLineDto,
  FixedAssetAttachmentDto,
  FixedAssetDetailDto,
  FixedAssetListItemDto,
} from './fixed-asset.model';
import { FixedAssetStatus, type FixedAssetStatusValue } from './fixed-asset.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return '';
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function textNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return defaultValue;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function dateOnlyStr(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = pickField(o, camel, pascal);
  if (typeof v === 'string') {
    const t = v.trim();
    return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t;
  }
  if (v && typeof v === 'object') {
    const d = v as Record<string, unknown>;
    const y = d['year'] ?? d['Year'];
    const m = d['month'] ?? d['Month'];
    const day = d['day'] ?? d['Day'];
    if (y != null && m != null && day != null) {
      return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return '';
}

const ASSET_STATUS: Record<string, FixedAssetStatusValue> = {
  Draft: FixedAssetStatus.Draft,
  Active: FixedAssetStatus.Active,
  UnderMaintenance: FixedAssetStatus.UnderMaintenance,
  Disposed: FixedAssetStatus.Disposed,
  FullyDepreciated: FixedAssetStatus.FullyDepreciated,
};

const ASSET_STATUS_NAME: Record<FixedAssetStatusValue, string> = {
  [FixedAssetStatus.Draft]: 'Draft',
  [FixedAssetStatus.Active]: 'Active',
  [FixedAssetStatus.UnderMaintenance]: 'UnderMaintenance',
  [FixedAssetStatus.Disposed]: 'Disposed',
  [FixedAssetStatus.FullyDepreciated]: 'FullyDepreciated',
};

function assetStatusName(o: Record<string, unknown>): string {
  const parsed = parseApiEnum(pickField(o, 'status', 'Status'), ASSET_STATUS, FixedAssetStatus.Draft);
  return ASSET_STATUS_NAME[parsed];
}

function normalizeRowVersion(o: Record<string, unknown>): string | null {
  const rv = o['rowVersion'] ?? o['RowVersion'];
  if (typeof rv === 'string' && rv.trim()) return rv;
  if (Array.isArray(rv)) return btoa(String.fromCharCode(...rv));
  return null;
}

export function normalizeFixedAssetListItem(raw: unknown): FixedAssetListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), ASSET_STATUS, FixedAssetStatus.Draft),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    assetCategoryPublicId:
      normalizeGuidString(str(o, 'assetCategoryPublicId', 'AssetCategoryPublicId')) ||
      str(o, 'assetCategoryPublicId', 'AssetCategoryPublicId'),
    categoryNameAr: str(o, 'categoryNameAr', 'CategoryNameAr'),
    categoryNameEn: str(o, 'categoryNameEn', 'CategoryNameEn'),
    costCenterPublicId:
      normalizeGuidString(str(o, 'costCenterPublicId', 'CostCenterPublicId')) ||
      str(o, 'costCenterPublicId', 'CostCenterPublicId'),
    costCenterNameAr: str(o, 'costCenterNameAr', 'CostCenterNameAr'),
    costCenterNameEn: str(o, 'costCenterNameEn', 'CostCenterNameEn'),
    acquisitionDate: str(o, 'acquisitionDate', 'AcquisitionDate'),
    acquisitionCost: num(o, 'acquisitionCost', 'AcquisitionCost'),
    accumulatedDepreciation: num(o, 'accumulatedDepreciation', 'AccumulatedDepreciation'),
    bookValue: num(o, 'bookValue', 'BookValue'),
    custodianNameAr: strNull(o, 'custodianNameAr', 'CustodianNameAr'),
    custodianNameEn: strNull(o, 'custodianNameEn', 'CustodianNameEn'),
  };
}

function normalizeDepreciationHistory(raw: unknown): AssetDepreciationHistoryItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const batchId = strNull(o, 'depreciationBatchPublicId', 'DepreciationBatchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    periodStart: str(o, 'periodStart', 'PeriodStart'),
    periodEnd: str(o, 'periodEnd', 'PeriodEnd'),
    amount: num(o, 'amount', 'Amount'),
    accumulatedAmountAfter: num(o, 'accumulatedAmountAfter', 'AccumulatedAmountAfter'),
    depreciationBatchPublicId: batchId,
  };
}

function normalizeTransferHistory(raw: unknown): AssetTransferHistoryItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    transferDate: str(o, 'transferDate', 'TransferDate'),
    fromBranchNameAr: str(o, 'fromBranchNameAr', 'FromBranchNameAr'),
    fromBranchNameEn: str(o, 'fromBranchNameEn', 'FromBranchNameEn'),
    toBranchNameAr: str(o, 'toBranchNameAr', 'ToBranchNameAr'),
    toBranchNameEn: str(o, 'toBranchNameEn', 'ToBranchNameEn'),
    reason: strNull(o, 'reason', 'Reason'),
  };
}

function normalizeMaintenanceLink(raw: unknown): AssetMaintenanceLinkDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    workOrderPublicId:
      normalizeGuidString(str(o, 'workOrderPublicId', 'WorkOrderPublicId')) ||
      str(o, 'workOrderPublicId', 'WorkOrderPublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: str(o, 'status', 'Status'),
  };
}

function normalizeJournalEntryLink(raw: unknown): AssetJournalEntryLinkDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    entryDate: str(o, 'entryDate', 'EntryDate'),
    entryType: str(o, 'entryType', 'EntryType'),
    amount: numNull(o, 'amount', 'Amount'),
  };
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeFixedAssetDetail(raw: unknown): FixedAssetDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const depRaw = (o['depreciationHistory'] ?? o['DepreciationHistory'] ?? []) as unknown[];
  const trRaw = (o['transfers'] ?? o['Transfers'] ?? []) as unknown[];
  const moRaw = (o['maintenanceWorkOrders'] ?? o['MaintenanceWorkOrders'] ?? []) as unknown[];
  const jeRaw = (o['journalEntries'] ?? o['JournalEntries'] ?? []) as unknown[];
  const custodianId = strNull(o, 'custodianEmployeePublicId', 'CustodianEmployeePublicId');
  return {
    ...normalizeFixedAssetListItem(raw),
    custodianEmployeePublicId: custodianId,
    custodianNameAr: strNull(o, 'custodianNameAr', 'CustodianNameAr'),
    custodianNameEn: strNull(o, 'custodianNameEn', 'CustodianNameEn'),
    salvageValue: num(o, 'salvageValue', 'SalvageValue'),
    usefulLifeMonths: num(o, 'usefulLifeMonths', 'UsefulLifeMonths'),
    depreciationMethod: str(o, 'depreciationMethod', 'DepreciationMethod'),
    rowVersion: normalizeRowVersion(o),
    purchaseInvoicePublicId: strNull(o, 'purchaseInvoicePublicId', 'PurchaseInvoicePublicId'),
    purchaseInvoiceDocumentNo: textNull(o, 'purchaseInvoiceDocumentNo', 'PurchaseInvoiceDocumentNo'),
    supplierNameAr: textNull(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: textNull(o, 'supplierNameEn', 'SupplierNameEn'),
    serialNumber: textNull(o, 'serialNumber', 'SerialNumber'),
    depreciationHistory: depRaw.map((row) => normalizeDepreciationHistory(row)),
    transfers: trRaw.map((row) => normalizeTransferHistory(row)),
    maintenanceWorkOrders: moRaw.map((row) => normalizeMaintenanceLink(row)),
    journalEntries: jeRaw.map((row) => normalizeJournalEntryLink(row)),
  };
}

export function normalizeFixedAssetAttachment(raw: unknown): FixedAssetAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    fixedAssetPublicId:
      normalizeGuidString(str(o, 'fixedAssetPublicId', 'FixedAssetPublicId')) ||
      str(o, 'fixedAssetPublicId', 'FixedAssetPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    fileSize: num(o, 'fileSize', 'FileSize'),
    uploadedAt: strNull(o, 'uploadedAt', 'UploadedAt') ?? undefined,
  };
}

export function normalizePagedFixedAssetItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) return data;
  return { ...data, items: items.map((row) => normalizeFixedAssetListItem(row)) };
}

export function normalizeAssetDashboard(raw: unknown): AssetDashboardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const byRaw = (o['byCategory'] ?? o['ByCategory'] ?? []) as unknown[];
  return {
    totalAssets: num(o, 'totalAssets', 'TotalAssets'),
    activeAssets: num(o, 'activeAssets', 'ActiveAssets'),
    draftAssets: num(o, 'draftAssets', 'DraftAssets'),
    underMaintenanceAssets: num(o, 'underMaintenanceAssets', 'UnderMaintenanceAssets'),
    fullyDepreciatedAssets: num(o, 'fullyDepreciatedAssets', 'FullyDepreciatedAssets'),
    disposedAssets: num(o, 'disposedAssets', 'DisposedAssets'),
    totalAcquisitionCost: num(o, 'totalAcquisitionCost', 'TotalAcquisitionCost'),
    totalAccumulatedDepreciation: num(o, 'totalAccumulatedDepreciation', 'TotalAccumulatedDepreciation'),
    totalBookValue: num(o, 'totalBookValue', 'TotalBookValue'),
    byCategory: byRaw.map((row) => {
      const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
      return {
        categoryPublicId:
          normalizeGuidString(str(r, 'categoryPublicId', 'CategoryPublicId')) ||
          str(r, 'categoryPublicId', 'CategoryPublicId'),
        categoryNameAr: str(r, 'categoryNameAr', 'CategoryNameAr'),
        categoryNameEn: str(r, 'categoryNameEn', 'CategoryNameEn'),
        assetCount: num(r, 'assetCount', 'AssetCount'),
        bookValue: num(r, 'bookValue', 'BookValue'),
      } satisfies AssetDashboardCategorySliceDto;
    }),
  };
}

export function normalizeDepreciationPreview(raw: unknown): DepreciationPreviewDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const batchId = strNull(o, 'batchPublicId', 'BatchPublicId');
  return {
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    accountingPeriodPublicId:
      normalizeGuidString(str(o, 'accountingPeriodPublicId', 'AccountingPeriodPublicId')) ||
      str(o, 'accountingPeriodPublicId', 'AccountingPeriodPublicId'),
    periodStart: str(o, 'periodStart', 'PeriodStart'),
    periodEnd: str(o, 'periodEnd', 'PeriodEnd'),
    assetCount: num(o, 'assetCount', 'AssetCount'),
    totalAmount: num(o, 'totalAmount', 'TotalAmount'),
    totalActiveAssets: num(o, 'totalActiveAssets', 'TotalActiveAssets'),
    pendingAssetCount: num(o, 'pendingAssetCount', 'PendingAssetCount'),
    periodBatchStatus: str(o, 'periodBatchStatus', 'PeriodBatchStatus') || 'None',
    batchPublicId: batchId,
    lines: linesRaw.map((row) => {
      const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
      return {
        assetPublicId:
          normalizeGuidString(str(r, 'assetPublicId', 'AssetPublicId')) ||
          str(r, 'assetPublicId', 'AssetPublicId'),
        code: str(r, 'code', 'Code'),
        nameAr: str(r, 'nameAr', 'NameAr'),
        nameEn: str(r, 'nameEn', 'NameEn'),
        amount: num(r, 'amount', 'Amount'),
        bookValue: num(r, 'bookValue', 'BookValue'),
        depreciationMethod: str(r, 'depreciationMethod', 'DepreciationMethod'),
        depreciationRatePercent: num(r, 'depreciationRatePercent', 'DepreciationRatePercent'),
        netBookValue: num(r, 'netBookValue', 'NetBookValue'),
        isProcessed: Boolean(r['isProcessed'] ?? r['IsProcessed']),
      } satisfies DepreciationPreviewLineDto;
    }),
  };
}

export function normalizeDisposeAssetPreview(raw: unknown): DisposeAssetPreviewDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  return {
    acquisitionCost: num(o, 'acquisitionCost', 'AcquisitionCost'),
    accumulatedDepreciation: num(o, 'accumulatedDepreciation', 'AccumulatedDepreciation'),
    bookValue: num(o, 'bookValue', 'BookValue'),
    disposalAmount: num(o, 'disposalAmount', 'DisposalAmount'),
    gainLoss: num(o, 'gainLoss', 'GainLoss'),
    requiresEarlyDisposalApproval: Boolean(o['requiresEarlyDisposalApproval'] ?? o['RequiresEarlyDisposalApproval']),
    remainingUsefulLifeMonths: num(o, 'remainingUsefulLifeMonths', 'RemainingUsefulLifeMonths'),
    lines: linesRaw.map((row) => {
      const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
      return {
        accountCode: str(r, 'accountCode', 'AccountCode'),
        accountNameAr: str(r, 'accountNameAr', 'AccountNameAr'),
        accountNameEn: str(r, 'accountNameEn', 'AccountNameEn'),
        debit: num(r, 'debit', 'Debit'),
        credit: num(r, 'credit', 'Credit'),
      } satisfies DisposeJournalPreviewLineDto;
    }),
  };
}

export function normalizeAssetRegisterReportRow(raw: unknown): AssetRegisterReportRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    status: assetStatusName(o),
    categoryNameAr: str(o, 'categoryNameAr', 'CategoryNameAr'),
    categoryNameEn: str(o, 'categoryNameEn', 'CategoryNameEn'),
    costCenterNameAr: str(o, 'costCenterNameAr', 'CostCenterNameAr'),
    costCenterNameEn: str(o, 'costCenterNameEn', 'CostCenterNameEn'),
    acquisitionDate: dateOnlyStr(o, 'acquisitionDate', 'AcquisitionDate'),
    acquisitionCost: num(o, 'acquisitionCost', 'AcquisitionCost'),
    accumulatedDepreciation: num(o, 'accumulatedDepreciation', 'AccumulatedDepreciation'),
    bookValue: num(o, 'bookValue', 'BookValue'),
  };
}

export function extractCreatedPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) return normalizeGuidString(pid) || pid;
  }
  return '';
}

export function normalizePagedFixedAssetResult(raw: unknown): PagedResult<FixedAssetListItemDto> {
  const data = (raw && typeof raw === 'object' ? raw : {}) as PagedResult<unknown>;
  return normalizePagedFixedAssetItems(data) as PagedResult<FixedAssetListItemDto>;
}
