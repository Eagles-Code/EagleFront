import type {
  TeardownLineDestinationValue,
  TeardownLineStatusValue,
  TeardownOrderStatusValue,
  TeardownPartConditionValue,
} from '../mro/teardown-order.model';

export const MaintenanceWorkOrderStatus = {
  Open: 1,
  InProgress: 2,
  ReadyForInvoice: 3,
  Closed: 4,
  Draft: 5,
  Received: 6,
  UnderInspection: 7,
  WaitingCustomerApproval: 8,
  Approved: 9,
  Rejected: 10,
  WaitingParts: 11,
  Assigned: 12,
  Paused: 13,
  Testing: 14,
  ReadyForDelivery: 15,
  Delivered: 16,
  Completed: 17,
  Cancelled: 18,
} as const;

export type MaintenanceWorkOrderStatusValue =
  (typeof MaintenanceWorkOrderStatus)[keyof typeof MaintenanceWorkOrderStatus];

export const MaintenanceApprovalDecision = {
  Pending: 1,
  Approved: 2,
  Rejected: 3,
} as const;

export type MaintenanceApprovalDecisionValue =
  (typeof MaintenanceApprovalDecision)[keyof typeof MaintenanceApprovalDecision];

export const MaintenanceTestingResult = {
  Pending: 1,
  Passed: 2,
  Failed: 3,
} as const;

export type MaintenanceTestingResultValue =
  (typeof MaintenanceTestingResult)[keyof typeof MaintenanceTestingResult];

export const MaintenanceAttachmentType = {
  General: 1,
  Receipt: 2,
  InspectionReport: 3,
  BeforePhoto: 4,
  AfterPhoto: 5,
  Invoice: 6,
  Warranty: 7,
} as const;

export interface MaintenanceWorkOrdersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  branchPublicId?: string;
  warehousePublicId?: string;
  customerPartnerPublicId?: string;
  status?: MaintenanceWorkOrderStatusValue;
  serialNo?: string;
}

export type MaintenanceWorkOrdersSummaryQuery = Omit<
  MaintenanceWorkOrdersListQuery,
  'pageNumber' | 'pageSize'
>;

export interface MaintenanceWorkOrderListItemDto {
  publicId: string;
  documentNo: string;
  createdAt: string;
  status: MaintenanceWorkOrderStatusValue;
  serialNo: string;
  customerNameAr: string;
  customerNameEn: string;
  deviceProductNameAr: string;
  deviceProductNameEn: string;
  branchNameAr: string;
  branchNameEn: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  partCount: number;
  partsTotal: number;
  linkedSalesInvoicePublicId?: string | null;
}

export interface MaintenanceWorkOrderPartLineDto {
  publicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  batchPublicId?: string | null;
  serialNumbers: string[];
  consumed: boolean;
}

export interface MaintenanceInspectionDto {
  publicId: string;
  findings: string;
  diagnosis?: string | null;
  inspectedAt: string;
}

export interface MaintenanceQuotationDto {
  publicId: string;
  laborAmount: number;
  partsAmount: number;
  taxAmount: number;
  discountAmount: number;
  netAmount: number;
  quotationDate: string;
  validUntil?: string | null;
  notes?: string | null;
}

export interface MaintenanceApprovalDto {
  publicId: string;
  decision: MaintenanceApprovalDecisionValue;
  requestedAt: string;
  decidedAt?: string | null;
  notes?: string | null;
}

export interface TechnicianAssignmentDto {
  publicId: string;
  technicianEmployeePublicId: string;
  technicianNameAr: string;
  technicianNameEn: string;
  assignedAt: string;
  unassignedAt?: string | null;
  notes?: string | null;
}

export interface MaintenanceLaborLineDto {
  publicId: string;
  description: string;
  hours: number;
  rate: number;
  lineTotal: number;
}

export interface MaintenancePartReservationDto {
  publicId: string;
  partPublicId: string;
  reservedQty: number;
  status: number;
  reservedAt: string;
}

export interface MaintenanceTestingDto {
  publicId: string;
  result: MaintenanceTestingResultValue;
  notes?: string | null;
  testedAt: string;
}

export interface MaintenanceDeliveryDto {
  publicId: string;
  deliveredAt: string;
  receivedByName?: string | null;
  notes?: string | null;
}

export interface MaintenanceWarrantyDto {
  publicId: string;
  startsAt: string;
  expiresAt: string;
  terms?: string | null;
}

export interface MaintenanceCommentDto {
  publicId: string;
  comment: string;
  createdAt: string;
}

export interface MaintenanceAttachmentDto {
  publicId: string;
  workOrderPublicId: string;
  attachmentType: number;
  fileName: string;
  filePath: string;
  fileSize: number;
  caption?: string | null;
  uploadedAt: string;
}

export interface MaintenanceWorkOrderDetailDto {
  publicId: string;
  documentNo: string;
  status: MaintenanceWorkOrderStatusValue;
  createdAt: string;
  notesAr?: string | null;
  notesEn?: string | null;
  serialNo: string;
  crmCustomerPublicId?: string | null;
  assetPublicId?: string | null;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  customerPartnerPublicId: string;
  customerNameAr: string;
  customerNameEn: string;
  deviceProductPublicId: string;
  deviceProductNameAr: string;
  deviceProductNameEn: string;
  currencyPublicId: string;
  currencyCode: string;
  linkedSalesInvoicePublicId?: string | null;
  linkedTeardownOrderPublicId?: string | null;
  partsSubTotal: number;
  laborSubTotal: number;
  parts: MaintenanceWorkOrderPartLineDto[];
  inspection?: MaintenanceInspectionDto | null;
  latestQuotation?: MaintenanceQuotationDto | null;
  latestApproval?: MaintenanceApprovalDto | null;
  technicianAssignments: TechnicianAssignmentDto[];
  laborLines: MaintenanceLaborLineDto[];
  partReservations: MaintenancePartReservationDto[];
  latestTesting?: MaintenanceTestingDto | null;
  delivery?: MaintenanceDeliveryDto | null;
  warranty?: MaintenanceWarrantyDto | null;
  comments: MaintenanceCommentDto[];
}

export interface MaintenanceWorkOrderSummaryDto {
  totalCount: number;
  openCount: number;
  inProgressCount: number;
  readyForInvoiceCount: number;
  closedCount: number;
  completedTodayCount: number;
  waitingApprovalCount: number;
  waitingPartsCount: number;
  delayedOrdersCount: number;
  averageRepairTimeHours: number;
  revenueTotal: number;
  technicianPerformance: TechnicianPerformanceDto[];
}

export interface TechnicianPerformanceDto {
  technicianEmployeePublicId: string;
  technicianNameAr: string;
  technicianNameEn: string;
  completedCount: number;
  activeCount: number;
}

export interface MaintenanceTimelineDto {
  history: MaintenanceHistoryItemDto[];
  statusHistory: MaintenanceStatusHistoryItemDto[];
}

export interface MaintenanceHistoryItemDto {
  publicId: string;
  action: number;
  description?: string | null;
  occurredAt: string;
  occurredBy?: number | null;
}

export interface MaintenanceStatusHistoryItemDto {
  publicId: string;
  fromStatus?: MaintenanceWorkOrderStatusValue | null;
  toStatus: MaintenanceWorkOrderStatusValue;
  reason?: string | null;
  changedAt: string;
  changedBy?: number | null;
}

export interface OpenMaintenanceWorkOrderBySerialDto {
  workOrderPublicId: string;
  workOrderNo: string;
}

export interface SerialInventoryTimelineItemDto {
  occurredAt: string;
  eventType: string;
  titleAr: string;
  titleEn: string;
  documentNo?: string | null;
  referencePublicId?: string | null;
  serialStatus?: number | null;
  movementType?: number | null;
  referenceEntityType?: number | null;
}

export interface CreateMaintenanceWorkOrderPayload {
  branchPublicId: string;
  warehousePublicId: string;
  customerPartnerPublicId: string;
  currencyPublicId: string;
  deviceProductPublicId: string;
  serialNo: string;
  notesAr?: string | null;
  notesEn?: string | null;
  crmCustomerPublicId?: string | null;
  assetPublicId?: string | null;
  costCenterPublicId?: string | null;
}

export interface AddMaintenanceWorkOrderPartPayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  batchPublicId?: string | null;
  serialNumbers?: string[] | null;
}

export interface CreateMaintenanceInvoicePayload {
  invoiceDate: string;
  dueDate?: string | null;
  exchangeRate?: number;
  paidAmount?: number | null;
  voucher?: File | null;
}

export interface MaintenanceWorkOrderTeardownLogSummaryDto {
  totalLines: number;
  inspectedLines: number;
  elapsedSeconds: number;
  plannedSeconds?: number | null;
  isOverPlan: boolean;
  responsibleTechnicianNameAr: string;
  responsibleTechnicianNameEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
}

export interface MaintenanceWorkOrderTeardownLogLineDto {
  publicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  removedSerialNumber?: string | null;
  qty: number;
  conditionAtTeardown?: TeardownPartConditionValue | null;
  actionTakenNotes?: string | null;
  storageLocationCode?: string | null;
  lineStatus: TeardownLineStatusValue;
  destination?: TeardownLineDestinationValue | null;
}

export interface MaintenanceWorkOrderTeardownLogDto {
  workOrderPublicId: string;
  documentNo: string;
  status: MaintenanceWorkOrderStatusValue;
  createdAt: string;
  deviceProductNameAr: string;
  deviceProductNameEn: string;
  serialNo: string;
  branchPublicId: string;
  warehousePublicId: string;
  deviceProductPublicId: string;
  inspection?: MaintenanceInspectionDto | null;
  teardownOrder?: {
    publicId: string;
    documentNo: string;
    status: TeardownOrderStatusValue;
    createdAt: string;
    updatedAt?: string | null;
  } | null;
  summary: MaintenanceWorkOrderTeardownLogSummaryDto;
  lines: MaintenanceWorkOrderTeardownLogLineDto[];
  parts: Array<{
    publicId: string;
    productNameAr: string;
    productNameEn: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
    consumed: boolean;
  }>;
  comments: MaintenanceCommentDto[];
  attachments: MaintenanceAttachmentDto[];
}

export interface PatchMaintenanceWorkOrderTeardownLogLinePayload {
  conditionAtTeardown?: TeardownPartConditionValue | null;
  storageLocationCode?: string | null;
  actionTakenNotes?: string | null;
}
