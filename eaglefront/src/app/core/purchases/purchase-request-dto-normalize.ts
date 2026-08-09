import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  ApprovalActionTypeValue,
  ApprovalStatusValue,
  DocumentStatusValue,
  PurchaseRequestApprovalStepDto,
  PurchaseRequestAttachmentDto,
  PurchaseRequestBudgetContextDto,
  PurchaseRequestDetailDto,
  PurchaseRequestLineDto,
  PurchaseRequestListItemDto,
  PurchaseRequestsSummaryDto,
} from './purchase-request.model';
import { ApprovalActionType, ApprovalStatus, DocumentStatus } from './purchase-request.model';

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

function bool(o: Record<string, unknown>, camel: string, pascal: string): boolean {
  const v = o[camel] ?? o[pascal];
  return v === true || v === 'true';
}

const DOC_STATUS: Record<string, DocumentStatusValue> = {
  Draft: DocumentStatus.Draft,
  PendingApproval: DocumentStatus.PendingApproval,
  Approved: DocumentStatus.Approved,
  Posted: DocumentStatus.Posted,
  Cancelled: DocumentStatus.Cancelled,
  Closed: DocumentStatus.Closed,
  UnderDelivery: DocumentStatus.UnderDelivery,
};

const APPROVAL_STATUS: Record<string, ApprovalStatusValue> = {
  NotRequired: ApprovalStatus.NotRequired,
  Pending: ApprovalStatus.Pending,
  Approved: ApprovalStatus.Approved,
  Rejected: ApprovalStatus.Rejected,
};

const ACTION_TYPE: Record<string, ApprovalActionTypeValue> = {
  Submit: ApprovalActionType.Submit,
  Approve: ApprovalActionType.Approve,
  Reject: ApprovalActionType.Reject,
  Cancel: ApprovalActionType.Cancel,
};

function normalizeLine(raw: unknown): PurchaseRequestLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    unitPublicId:
      normalizeGuidString(str(o, 'unitPublicId', 'UnitPublicId')) || str(o, 'unitPublicId', 'UnitPublicId'),
    unitNameAr: str(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: str(o, 'unitNameEn', 'UnitNameEn'),
    qty: num(o, 'qty', 'Qty', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    lineTotal: num(o, 'lineTotal', 'LineTotal', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
  };
}

export function normalizePurchaseRequestListItem(raw: unknown): PurchaseRequestListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    requestDate: str(o, 'requestDate', 'RequestDate'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    supplierNameAr: strNull(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: strNull(o, 'supplierNameEn', 'SupplierNameEn'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      APPROVAL_STATUS,
      ApprovalStatus.NotRequired,
    ),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
    convertedPurchaseOrderPublicId: (() => {
      const poPid = strNull(o, 'convertedPurchaseOrderPublicId', 'ConvertedPurchaseOrderPublicId');
      return poPid ? normalizeGuidString(poPid) || poPid : null;
    })(),
  };
}

export function normalizeBudgetSummary(raw: unknown): PurchaseRequestBudgetContextDto | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const ccPid = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');
  return {
    costCenterPublicId: ccPid ? normalizeGuidString(ccPid) || ccPid : null,
    costCenterCode: strNull(o, 'costCenterCode', 'CostCenterCode'),
    costCenterNameAr: strNull(o, 'costCenterNameAr', 'CostCenterNameAr'),
    costCenterNameEn: strNull(o, 'costCenterNameEn', 'CostCenterNameEn'),
    annualBudget: num(o, 'annualBudget', 'AnnualBudget', 0) || null,
    committedAmount: num(o, 'committedAmount', 'CommittedAmount', 0) || null,
    actualAmount: num(o, 'actualAmount', 'ActualAmount', 0) || null,
    availableBudget: num(o, 'availableBudget', 'AvailableBudget', 0) || null,
    utilizationPercent: num(o, 'utilizationPercent', 'UtilizationPercent', 0) || null,
    isOverBudget: bool(o, 'isOverBudget', 'IsOverBudget'),
    fiscalYearPublicId: (() => {
      const pid = strNull(o, 'fiscalYearPublicId', 'FiscalYearPublicId');
      return pid ? normalizeGuidString(pid) || pid : null;
    })(),
    periodStart: strNull(o, 'periodStart', 'PeriodStart'),
    periodEnd: strNull(o, 'periodEnd', 'PeriodEnd'),
  };
}

function normalizeStep(raw: unknown): PurchaseRequestApprovalStepDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    stepNo: num(o, 'stepNo', 'StepNo', 0),
    totalSteps: num(o, 'totalSteps', 'TotalSteps', 1),
    actionType: parseApiEnum(pickField(o, 'actionType', 'ActionType'), ACTION_TYPE, ApprovalActionType.Submit),
    actorName: str(o, 'actorName', 'ActorName'),
    actionAt: str(o, 'actionAt', 'ActionAt'),
    isCurrent: bool(o, 'isCurrent', 'IsCurrent'),
    stepLabelAr: strNull(o, 'stepLabelAr', 'StepLabelAr'),
    stepLabelEn: strNull(o, 'stepLabelEn', 'StepLabelEn'),
  };
}

function normalizeAttachment(raw: unknown): PurchaseRequestAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    purchaseRequestPublicId:
      normalizeGuidString(str(o, 'purchaseRequestPublicId', 'PurchaseRequestPublicId')) ||
      str(o, 'purchaseRequestPublicId', 'PurchaseRequestPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function normalizePurchaseRequestDetail(raw: unknown): PurchaseRequestDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const stepsRaw = (o['approvalSteps'] ?? o['ApprovalSteps'] ?? []) as unknown[];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const rv = o['rowVersion'] ?? o['RowVersion'];
  let rowVersion: string | null = null;
  if (typeof rv === 'string') rowVersion = rv;
  else if (rv instanceof ArrayBuffer) rowVersion = btoa(String.fromCharCode(...new Uint8Array(rv)));

  const supPid = strNull(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId');
  const poPid = strNull(o, 'convertedPurchaseOrderPublicId', 'ConvertedPurchaseOrderPublicId');

  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    supplierPartnerPublicId: supPid ? normalizeGuidString(supPid) || supPid : null,
    supplierNameAr: strNull(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: strNull(o, 'supplierNameEn', 'SupplierNameEn'),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    requestDate: str(o, 'requestDate', 'RequestDate'),
    requiredDate: strNull(o, 'requiredDate', 'RequiredDate'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      APPROVAL_STATUS,
      ApprovalStatus.NotRequired,
    ),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountType: num(o, 'discountType', 'DiscountType', 0) || null,
    discountValue: num(o, 'discountValue', 'DiscountValue', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    submittedAt: strNull(o, 'submittedAt', 'SubmittedAt'),
    reviewedAt: strNull(o, 'reviewedAt', 'ReviewedAt'),
    reviewNotesAr: strNull(o, 'reviewNotesAr', 'ReviewNotesAr'),
    reviewNotesEn: strNull(o, 'reviewNotesEn', 'ReviewNotesEn'),
    requestedByName: str(o, 'requestedByName', 'RequestedByName'),
    requesterDepartmentNameAr: strNull(o, 'requesterDepartmentNameAr', 'RequesterDepartmentNameAr'),
    requesterDepartmentNameEn: strNull(o, 'requesterDepartmentNameEn', 'RequesterDepartmentNameEn'),
    accountingEntryNo: strNull(o, 'accountingEntryNo', 'AccountingEntryNo'),
    convertedPurchaseOrderPublicId: poPid ? normalizeGuidString(poPid) || poPid : null,
    rowVersion,
    budgetContext: normalizeBudgetSummary(o['budgetContext'] ?? o['BudgetContext']),
    lines: linesRaw.map(normalizeLine),
    approvalSteps: stepsRaw.map(normalizeStep),
    attachments: attachRaw.map(normalizeAttachment),
  };
}

export function normalizePagedPurchaseRequestResult(raw: unknown): PagedResult<PurchaseRequestListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items'] ?? []) as unknown[];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', 0);
  const totalPagesRaw = num(o, 'totalPages', 'TotalPages', 0);
  const totalPages =
    totalPagesRaw > 0 ? totalPagesRaw : pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0;
  return {
    items: itemsRaw.map(normalizePurchaseRequestListItem),
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizePurchaseRequestsSummary(raw: unknown): PurchaseRequestsSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalRequests: num(o, 'totalRequests', 'TotalRequests', 0),
    monthlyPurchaseValue: num(o, 'monthlyPurchaseValue', 'MonthlyPurchaseValue', 0),
    totalValue: num(o, 'totalValue', 'TotalValue', 0),
    pendingApprovalCount: num(o, 'pendingApprovalCount', 'PendingApprovalCount', 0),
    completionRatePercent: num(o, 'completionRatePercent', 'CompletionRatePercent', 0),
  };
}
