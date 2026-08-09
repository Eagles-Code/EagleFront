export const DocumentStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Posted: 4,
  Cancelled: 5,
  Closed: 6,
  UnderDelivery: 7,
} as const;

export type DocumentStatusValue = (typeof DocumentStatus)[keyof typeof DocumentStatus];

export const ApprovalStatus = {
  NotRequired: 1,
  Pending: 2,
  Approved: 3,
  Rejected: 4,
} as const;

export type ApprovalStatusValue = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

export const ApprovalActionType = {
  Submit: 1,
  Approve: 2,
  Reject: 3,
  Cancel: 4,
} as const;

export type ApprovalActionTypeValue = (typeof ApprovalActionType)[keyof typeof ApprovalActionType];

export interface PurchaseRequestListItemDto {
  publicId: string;
  documentNo: string;
  requestDate: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  supplierNameAr?: string | null;
  supplierNameEn?: string | null;
  netTotal: number;
  currencyCode: string;
  status: DocumentStatusValue;
  approvalStatus: ApprovalStatusValue;
  lineCount: number;
  convertedPurchaseOrderPublicId?: string | null;
}

export interface PurchaseRequestLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
}

export interface PurchaseRequestApprovalStepDto {
  stepNo: number;
  totalSteps: number;
  actionType: ApprovalActionTypeValue;
  actorName: string;
  actionAt: string;
  isCurrent: boolean;
  stepLabelAr?: string | null;
  stepLabelEn?: string | null;
}

export interface PurchaseRequestBudgetContextDto {
  costCenterPublicId?: string | null;
  costCenterCode?: string | null;
  costCenterNameAr?: string | null;
  costCenterNameEn?: string | null;
  annualBudget?: number | null;
  committedAmount?: number | null;
  actualAmount?: number | null;
  availableBudget?: number | null;
  utilizationPercent?: number | null;
  isOverBudget?: boolean;
  fiscalYearPublicId?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
}

export interface PurchaseRequestAttachmentDto {
  publicId: string;
  purchaseRequestPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface PurchaseRequestDetailDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  supplierPartnerPublicId?: string | null;
  supplierNameAr?: string | null;
  supplierNameEn?: string | null;
  currencyPublicId: string;
  currencyCode: string;
  exchangeRate: number;
  requestDate: string;
  requiredDate?: string | null;
  status: DocumentStatusValue;
  approvalStatus: ApprovalStatusValue;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  notesAr?: string | null;
  notesEn?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewNotesAr?: string | null;
  reviewNotesEn?: string | null;
  requestedByName: string;
  requesterDepartmentNameAr?: string | null;
  requesterDepartmentNameEn?: string | null;
  accountingEntryNo?: string | null;
  convertedPurchaseOrderPublicId?: string | null;
  rowVersion?: string | null;
  budgetContext?: PurchaseRequestBudgetContextDto | null;
  lines: PurchaseRequestLineDto[];
  approvalSteps: PurchaseRequestApprovalStepDto[];
  attachments: PurchaseRequestAttachmentDto[];
}

export interface PurchaseRequestsSummaryDto {
  totalRequests: number;
  monthlyPurchaseValue: number;
  totalValue: number;
  pendingApprovalCount: number;
  completionRatePercent: number;
}

export interface PurchaseRequestsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  approvalStatus?: ApprovalStatusValue | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  eligibleForOrder?: boolean | null;
}

export type PurchaseRequestsSummaryQuery = Omit<
  PurchaseRequestsListQuery,
  'pageNumber' | 'pageSize' | 'search' | 'eligibleForOrder'
>;

export interface PurchaseRequestLineInput {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxes?: { taxRatePublicId: string; taxRateSnapshot: number; taxAmount: number }[];
}

export interface PurchaseRequestDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  supplierPartnerPublicId?: string | null;
  costCenterPublicId?: string | null;
  currencyPublicId: string;
  requestDate: string;
  requiredDate?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  exchangeRate: number;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  lines: PurchaseRequestLineInput[];
  rowVersion?: string | null;
}
