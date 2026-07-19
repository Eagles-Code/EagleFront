import { parseApiEnum } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import {
  MaintenanceWorkOrderStatus,
  type MaintenanceApprovalDecisionValue,
  type MaintenanceTestingResultValue,
  type MaintenanceWorkOrderDetailDto,
  type MaintenanceWorkOrderListItemDto,
  type MaintenanceWorkOrderPartLineDto,
  type MaintenanceWorkOrderStatusValue,
  type MaintenanceWorkOrderSummaryDto,
  type MaintenanceWorkOrderTeardownLogDto,
  type MaintenanceWorkOrderTeardownLogLineDto,
  type MaintenanceWorkOrderTeardownLogSummaryDto,
  type OpenMaintenanceWorkOrderBySerialDto,
  type SerialInventoryTimelineItemDto,
} from './maintenance-work-order.model';
import { parseTeardownOrderStatus } from '../mro/teardown-order-dto-normalize';
import {
  TeardownLineDestination,
  TeardownLineStatus,
  TeardownPartCondition,
  type TeardownLineDestinationValue,
  type TeardownLineStatusValue,
  type TeardownPartConditionValue,
} from '../mro/teardown-order.model';

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

const MAINTENANCE_WO_STATUS_BY_NAME: Record<string, MaintenanceWorkOrderStatusValue> = {
  Open: MaintenanceWorkOrderStatus.Open,
  InProgress: MaintenanceWorkOrderStatus.InProgress,
  ReadyForInvoice: MaintenanceWorkOrderStatus.ReadyForInvoice,
  Closed: MaintenanceWorkOrderStatus.Closed,
  Draft: MaintenanceWorkOrderStatus.Draft,
  Received: MaintenanceWorkOrderStatus.Received,
  UnderInspection: MaintenanceWorkOrderStatus.UnderInspection,
  WaitingCustomerApproval: MaintenanceWorkOrderStatus.WaitingCustomerApproval,
  Approved: MaintenanceWorkOrderStatus.Approved,
  Rejected: MaintenanceWorkOrderStatus.Rejected,
  WaitingParts: MaintenanceWorkOrderStatus.WaitingParts,
  Assigned: MaintenanceWorkOrderStatus.Assigned,
  Paused: MaintenanceWorkOrderStatus.Paused,
  Testing: MaintenanceWorkOrderStatus.Testing,
  ReadyForDelivery: MaintenanceWorkOrderStatus.ReadyForDelivery,
  Delivered: MaintenanceWorkOrderStatus.Delivered,
  Completed: MaintenanceWorkOrderStatus.Completed,
  Cancelled: MaintenanceWorkOrderStatus.Cancelled,
};

export function parseMaintenanceWorkOrderStatus(v: unknown): MaintenanceWorkOrderStatusValue {
  return parseApiEnum(v, MAINTENANCE_WO_STATUS_BY_NAME, MaintenanceWorkOrderStatus.Open);
}

function status(v: unknown): MaintenanceWorkOrderStatusValue {
  return parseMaintenanceWorkOrderStatus(v);
}

export function normalizeMaintenanceWorkOrderListItem(raw: unknown): MaintenanceWorkOrderListItemDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    status: status(r['status'] ?? r['Status']),
    serialNo: str(r['serialNo'] ?? r['SerialNo']),
    customerNameAr: str(r['customerNameAr'] ?? r['CustomerNameAr']),
    customerNameEn: str(r['customerNameEn'] ?? r['CustomerNameEn']),
    deviceProductNameAr: str(r['deviceProductNameAr'] ?? r['DeviceProductNameAr']),
    deviceProductNameEn: str(r['deviceProductNameEn'] ?? r['DeviceProductNameEn']),
    branchNameAr: str(r['branchNameAr'] ?? r['BranchNameAr']),
    branchNameEn: str(r['branchNameEn'] ?? r['BranchNameEn']),
    warehouseNameAr: str(r['warehouseNameAr'] ?? r['WarehouseNameAr']),
    warehouseNameEn: str(r['warehouseNameEn'] ?? r['WarehouseNameEn']),
    partCount: num(r['partCount'] ?? r['PartCount']),
    partsTotal: num(r['partsTotal'] ?? r['PartsTotal']),
    linkedSalesInvoicePublicId: (r['linkedSalesInvoicePublicId'] ?? r['LinkedSalesInvoicePublicId']) as
      | string
      | null
      | undefined,
  };
}

export function normalizePagedMaintenanceWorkOrders(raw: unknown): PagedResult<MaintenanceWorkOrderListItemDto> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = (r['items'] ?? r['Items'] ?? []) as unknown[];
  const pageSize = num(r['pageSize'] ?? r['PageSize'], 10);
  const totalCount = num(r['totalCount'] ?? r['TotalCount']);
  const totalPages =
    num(r['totalPages'] ?? r['TotalPages']) ||
    (pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return {
    items: itemsRaw.map(normalizeMaintenanceWorkOrderListItem),
    pageNumber: num(r['pageNumber'] ?? r['PageNumber'], 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

function normalizePart(raw: unknown): MaintenanceWorkOrderPartLineDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const serials = (r['serialNumbers'] ?? r['SerialNumbers'] ?? []) as unknown[];
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    productPublicId: str(r['productPublicId'] ?? r['ProductPublicId']),
    productVariantPublicId: (r['productVariantPublicId'] ?? r['ProductVariantPublicId']) as string | null | undefined,
    productNameAr: str(r['productNameAr'] ?? r['ProductNameAr']),
    productNameEn: str(r['productNameEn'] ?? r['ProductNameEn']),
    unitPublicId: str(r['unitPublicId'] ?? r['UnitPublicId']),
    unitNameAr: str(r['unitNameAr'] ?? r['UnitNameAr']),
    unitNameEn: str(r['unitNameEn'] ?? r['UnitNameEn']),
    qty: num(r['qty'] ?? r['Qty']),
    unitPrice: num(r['unitPrice'] ?? r['UnitPrice']),
    lineTotal: num(r['lineTotal'] ?? r['LineTotal']),
    batchPublicId: (r['batchPublicId'] ?? r['BatchPublicId']) as string | null | undefined,
    serialNumbers: serials.map((s) => str(s)),
    consumed: Boolean(r['consumed'] ?? r['Consumed']),
  };
}

export function normalizeMaintenanceWorkOrderDetail(raw: unknown): MaintenanceWorkOrderDetailDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const partsRaw = (r['parts'] ?? r['Parts'] ?? []) as unknown[];
  const laborRaw = (r['laborLines'] ?? r['LaborLines'] ?? []) as unknown[];
  const assignRaw = (r['technicianAssignments'] ?? r['TechnicianAssignments'] ?? []) as unknown[];
  const resRaw = (r['partReservations'] ?? r['PartReservations'] ?? []) as unknown[];
  const commentsRaw = (r['comments'] ?? r['Comments'] ?? []) as unknown[];
  const inspectionRaw = r['inspection'] ?? r['Inspection'];
  const quotationRaw = r['latestQuotation'] ?? r['LatestQuotation'];
  const approvalRaw = r['latestApproval'] ?? r['LatestApproval'];
  const testingRaw = r['latestTesting'] ?? r['LatestTesting'];
  const deliveryRaw = r['delivery'] ?? r['Delivery'];
  const warrantyRaw = r['warranty'] ?? r['Warranty'];

  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    status: status(r['status'] ?? r['Status']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    notesAr: (r['notesAr'] ?? r['NotesAr']) as string | null | undefined,
    notesEn: (r['notesEn'] ?? r['NotesEn']) as string | null | undefined,
    serialNo: str(r['serialNo'] ?? r['SerialNo']),
    crmCustomerPublicId: (r['crmCustomerPublicId'] ?? r['CrmCustomerPublicId']) as string | null | undefined,
    assetPublicId: (r['assetPublicId'] ?? r['AssetPublicId']) as string | null | undefined,
    branchPublicId: str(r['branchPublicId'] ?? r['BranchPublicId']),
    branchNameAr: str(r['branchNameAr'] ?? r['BranchNameAr']),
    branchNameEn: str(r['branchNameEn'] ?? r['BranchNameEn']),
    warehousePublicId: str(r['warehousePublicId'] ?? r['WarehousePublicId']),
    warehouseNameAr: str(r['warehouseNameAr'] ?? r['WarehouseNameAr']),
    warehouseNameEn: str(r['warehouseNameEn'] ?? r['WarehouseNameEn']),
    customerPartnerPublicId: str(r['customerPartnerPublicId'] ?? r['CustomerPartnerPublicId']),
    customerNameAr: str(r['customerNameAr'] ?? r['CustomerNameAr']),
    customerNameEn: str(r['customerNameEn'] ?? r['CustomerNameEn']),
    deviceProductPublicId: str(r['deviceProductPublicId'] ?? r['DeviceProductPublicId']),
    deviceProductNameAr: str(r['deviceProductNameAr'] ?? r['DeviceProductNameAr']),
    deviceProductNameEn: str(r['deviceProductNameEn'] ?? r['DeviceProductNameEn']),
    currencyPublicId: str(r['currencyPublicId'] ?? r['CurrencyPublicId']),
    currencyCode: str(r['currencyCode'] ?? r['CurrencyCode']),
    linkedSalesInvoicePublicId: (r['linkedSalesInvoicePublicId'] ?? r['LinkedSalesInvoicePublicId']) as
      | string
      | null
      | undefined,
    linkedTeardownOrderPublicId: (r['linkedTeardownOrderPublicId'] ?? r['LinkedTeardownOrderPublicId']) as
      | string
      | null
      | undefined,
    partsSubTotal: num(r['partsSubTotal'] ?? r['PartsSubTotal']),
    laborSubTotal: num(r['laborSubTotal'] ?? r['LaborSubTotal']),
    parts: partsRaw.map(normalizePart),
    inspection: inspectionRaw ? normalizeInspection(inspectionRaw) : null,
    latestQuotation: quotationRaw ? normalizeQuotation(quotationRaw) : null,
    latestApproval: approvalRaw ? normalizeApproval(approvalRaw) : null,
    technicianAssignments: assignRaw.map(normalizeAssignment),
    laborLines: laborRaw.map(normalizeLabor),
    partReservations: resRaw.map(normalizeReservation),
    latestTesting: testingRaw ? normalizeTesting(testingRaw) : null,
    delivery: deliveryRaw ? normalizeDelivery(deliveryRaw) : null,
    warranty: warrantyRaw ? normalizeWarranty(warrantyRaw) : null,
    comments: commentsRaw.map(normalizeComment),
  };
}

function normalizeInspection(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    findings: str(r['findings'] ?? r['Findings']),
    diagnosis: (r['diagnosis'] ?? r['Diagnosis']) as string | null | undefined,
    inspectedAt: str(r['inspectedAt'] ?? r['InspectedAt']),
  };
}

function normalizeQuotation(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    laborAmount: num(r['laborAmount'] ?? r['LaborAmount']),
    partsAmount: num(r['partsAmount'] ?? r['PartsAmount']),
    taxAmount: num(r['taxAmount'] ?? r['TaxAmount']),
    discountAmount: num(r['discountAmount'] ?? r['DiscountAmount']),
    netAmount: num(r['netAmount'] ?? r['NetAmount']),
    quotationDate: str(r['quotationDate'] ?? r['QuotationDate']),
    validUntil: (r['validUntil'] ?? r['ValidUntil']) as string | null | undefined,
    notes: (r['notes'] ?? r['Notes']) as string | null | undefined,
  };
}

function normalizeApproval(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    decision: num(r['decision'] ?? r['Decision'], 1) as MaintenanceApprovalDecisionValue,
    requestedAt: str(r['requestedAt'] ?? r['RequestedAt']),
    decidedAt: (r['decidedAt'] ?? r['DecidedAt']) as string | null | undefined,
    notes: (r['notes'] ?? r['Notes']) as string | null | undefined,
  };
}

function normalizeAssignment(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    technicianEmployeePublicId: str(r['technicianEmployeePublicId'] ?? r['TechnicianEmployeePublicId']),
    technicianNameAr: str(r['technicianNameAr'] ?? r['TechnicianNameAr']),
    technicianNameEn: str(r['technicianNameEn'] ?? r['TechnicianNameEn']),
    assignedAt: str(r['assignedAt'] ?? r['AssignedAt']),
    unassignedAt: (r['unassignedAt'] ?? r['UnassignedAt']) as string | null | undefined,
    notes: (r['notes'] ?? r['Notes']) as string | null | undefined,
  };
}

function normalizeLabor(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    description: str(r['description'] ?? r['Description']),
    hours: num(r['hours'] ?? r['Hours']),
    rate: num(r['rate'] ?? r['Rate']),
    lineTotal: num(r['lineTotal'] ?? r['LineTotal']),
  };
}

function normalizeReservation(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    partPublicId: str(r['partPublicId'] ?? r['PartPublicId']),
    reservedQty: num(r['reservedQty'] ?? r['ReservedQty']),
    status: num(r['status'] ?? r['Status']),
    reservedAt: str(r['reservedAt'] ?? r['ReservedAt']),
  };
}

function normalizeTesting(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    result: num(r['result'] ?? r['Result'], 1) as MaintenanceTestingResultValue,
    notes: (r['notes'] ?? r['Notes']) as string | null | undefined,
    testedAt: str(r['testedAt'] ?? r['TestedAt']),
  };
}

function normalizeDelivery(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    deliveredAt: str(r['deliveredAt'] ?? r['DeliveredAt']),
    receivedByName: (r['receivedByName'] ?? r['ReceivedByName']) as string | null | undefined,
    notes: (r['notes'] ?? r['Notes']) as string | null | undefined,
  };
}

function normalizeWarranty(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    startsAt: str(r['startsAt'] ?? r['StartsAt']),
    expiresAt: str(r['expiresAt'] ?? r['ExpiresAt']),
    terms: (r['terms'] ?? r['Terms']) as string | null | undefined,
  };
}

function normalizeComment(raw: unknown) {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    comment: str(r['comment'] ?? r['Comment']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
  };
}

export function normalizeMaintenanceWorkOrderSummary(raw: unknown): MaintenanceWorkOrderSummaryDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const techRaw = (r['technicianPerformance'] ?? r['TechnicianPerformance'] ?? []) as unknown[];
  return {
    totalCount: num(r['totalCount'] ?? r['TotalCount']),
    openCount: num(r['openCount'] ?? r['OpenCount']),
    inProgressCount: num(r['inProgressCount'] ?? r['InProgressCount']),
    readyForInvoiceCount: num(r['readyForInvoiceCount'] ?? r['ReadyForInvoiceCount']),
    closedCount: num(r['closedCount'] ?? r['ClosedCount']),
    completedTodayCount: num(r['completedTodayCount'] ?? r['CompletedTodayCount']),
    waitingApprovalCount: num(r['waitingApprovalCount'] ?? r['WaitingApprovalCount']),
    waitingPartsCount: num(r['waitingPartsCount'] ?? r['WaitingPartsCount']),
    delayedOrdersCount: num(r['delayedOrdersCount'] ?? r['DelayedOrdersCount']),
    averageRepairTimeHours: num(r['averageRepairTimeHours'] ?? r['AverageRepairTimeHours']),
    revenueTotal: num(r['revenueTotal'] ?? r['RevenueTotal']),
    technicianPerformance: techRaw.map((item) => {
      const t = (item ?? {}) as Record<string, unknown>;
      return {
        technicianEmployeePublicId: str(t['technicianEmployeePublicId'] ?? t['TechnicianEmployeePublicId']),
        technicianNameAr: str(t['technicianNameAr'] ?? t['TechnicianNameAr']),
        technicianNameEn: str(t['technicianNameEn'] ?? t['TechnicianNameEn']),
        completedCount: num(t['completedCount'] ?? t['CompletedCount']),
        activeCount: num(t['activeCount'] ?? t['ActiveCount']),
      };
    }),
  };
}

export function normalizeOpenBySerial(raw: unknown): OpenMaintenanceWorkOrderBySerialDto | null {
  if (!raw) return null;
  const r = raw as Record<string, unknown>;
  return {
    workOrderPublicId: str(r['workOrderPublicId'] ?? r['WorkOrderPublicId']),
    workOrderNo: str(r['workOrderNo'] ?? r['WorkOrderNo']),
  };
}

export function normalizeSerialTimeline(raw: unknown): SerialInventoryTimelineItemDto[] {
  const list = (raw ?? []) as unknown[];
  return list.map((item) => {
    const r = (item ?? {}) as Record<string, unknown>;
    return {
      occurredAt: str(r['occurredAt'] ?? r['OccurredAt']),
      eventType: str(r['eventType'] ?? r['EventType']),
      titleAr: str(r['titleAr'] ?? r['TitleAr']),
      titleEn: str(r['titleEn'] ?? r['TitleEn']),
      documentNo: (r['documentNo'] ?? r['DocumentNo']) as string | null | undefined,
      referencePublicId: (r['referencePublicId'] ?? r['ReferencePublicId']) as string | null | undefined,
      serialStatus: (r['serialStatus'] ?? r['SerialStatus']) as number | null | undefined,
      movementType: (r['movementType'] ?? r['MovementType']) as number | null | undefined,
      referenceEntityType: (r['referenceEntityType'] ?? r['ReferenceEntityType']) as number | null | undefined,
    };
  });
}

const PART_CONDITION_BY_NAME: Record<string, TeardownPartConditionValue> = {
  Sound: TeardownPartCondition.Sound,
  SevereWear: TeardownPartCondition.SevereWear,
  TotalDamage: TeardownPartCondition.TotalDamage,
  Usable: TeardownPartCondition.Usable,
  NeedsMaintenance: TeardownPartCondition.NeedsMaintenance,
};

const LINE_STATUS_BY_NAME: Record<string, TeardownLineStatusValue> = {
  Removed: TeardownLineStatus.Removed,
  Allocated: TeardownLineStatus.Allocated,
  PendingReturn: TeardownLineStatus.PendingReturn,
  Reinstalled: TeardownLineStatus.Reinstalled,
};

const LINE_DESTINATION_BY_NAME: Record<string, TeardownLineDestinationValue> = {
  ReturnToStock: TeardownLineDestination.ReturnToStock,
  AllocatedToProduction: TeardownLineDestination.AllocatedToProduction,
  AllocatedToMaintenance: TeardownLineDestination.AllocatedToMaintenance,
};

function parsePartCondition(v: unknown): TeardownPartConditionValue | null {
  if (v == null) return null;
  return parseApiEnum(v, PART_CONDITION_BY_NAME, TeardownPartCondition.Sound);
}

function normalizeTeardownLogLine(raw: unknown): MaintenanceWorkOrderTeardownLogLineDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const destRaw = r['destination'] ?? r['Destination'];
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    productCode: str(r['productCode'] ?? r['ProductCode']),
    productNameAr: str(r['productNameAr'] ?? r['ProductNameAr']),
    productNameEn: str(r['productNameEn'] ?? r['ProductNameEn']),
    removedSerialNumber: (r['removedSerialNumber'] ?? r['RemovedSerialNumber']) as string | null | undefined,
    qty: num(r['qty'] ?? r['Qty'], 1),
    conditionAtTeardown: parsePartCondition(r['conditionAtTeardown'] ?? r['ConditionAtTeardown']),
    actionTakenNotes: (r['actionTakenNotes'] ?? r['ActionTakenNotes']) as string | null | undefined,
    storageLocationCode: (r['storageLocationCode'] ?? r['StorageLocationCode']) as string | null | undefined,
    lineStatus: parseApiEnum(r['lineStatus'] ?? r['LineStatus'], LINE_STATUS_BY_NAME, TeardownLineStatus.Removed),
    destination: destRaw != null ? parseApiEnum(destRaw, LINE_DESTINATION_BY_NAME, TeardownLineDestination.ReturnToStock) : null,
  };
}

function normalizeTeardownLogSummary(raw: unknown): MaintenanceWorkOrderTeardownLogSummaryDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const plannedRaw = r['plannedSeconds'] ?? r['PlannedSeconds'];
  return {
    totalLines: num(r['totalLines'] ?? r['TotalLines']),
    inspectedLines: num(r['inspectedLines'] ?? r['InspectedLines']),
    elapsedSeconds: num(r['elapsedSeconds'] ?? r['ElapsedSeconds']),
    plannedSeconds: plannedRaw == null ? null : num(plannedRaw),
    isOverPlan: Boolean(r['isOverPlan'] ?? r['IsOverPlan']),
    responsibleTechnicianNameAr: str(r['responsibleTechnicianNameAr'] ?? r['ResponsibleTechnicianNameAr']),
    responsibleTechnicianNameEn: str(r['responsibleTechnicianNameEn'] ?? r['ResponsibleTechnicianNameEn']),
    departmentNameAr: str(r['departmentNameAr'] ?? r['DepartmentNameAr']),
    departmentNameEn: str(r['departmentNameEn'] ?? r['DepartmentNameEn']),
  };
}

export function normalizeMaintenanceWorkOrderTeardownLog(raw: unknown): MaintenanceWorkOrderTeardownLogDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const linesRaw = (r['lines'] ?? r['Lines'] ?? []) as unknown[];
  const partsRaw = (r['parts'] ?? r['Parts'] ?? []) as unknown[];
  const commentsRaw = (r['comments'] ?? r['Comments'] ?? []) as unknown[];
  const attachmentsRaw = (r['attachments'] ?? r['Attachments'] ?? []) as unknown[];
  const inspectionRaw = r['inspection'] ?? r['Inspection'];
  const teardownRaw = r['teardownOrder'] ?? r['TeardownOrder'];
  const summaryRaw = r['summary'] ?? r['Summary'];

  return {
    workOrderPublicId: str(r['workOrderPublicId'] ?? r['WorkOrderPublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    status: status(r['status'] ?? r['Status']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    deviceProductNameAr: str(r['deviceProductNameAr'] ?? r['DeviceProductNameAr']),
    deviceProductNameEn: str(r['deviceProductNameEn'] ?? r['DeviceProductNameEn']),
    serialNo: str(r['serialNo'] ?? r['SerialNo']),
    branchPublicId: str(r['branchPublicId'] ?? r['BranchPublicId']),
    warehousePublicId: str(r['warehousePublicId'] ?? r['WarehousePublicId']),
    deviceProductPublicId: str(r['deviceProductPublicId'] ?? r['DeviceProductPublicId']),
    inspection: inspectionRaw ? normalizeInspection(inspectionRaw) : null,
    teardownOrder: teardownRaw
      ? (() => {
          const t = (teardownRaw ?? {}) as Record<string, unknown>;
          return {
            publicId: str(t['publicId'] ?? t['PublicId']),
            documentNo: str(t['documentNo'] ?? t['DocumentNo']),
            status: parseTeardownOrderStatus(t['status'] ?? t['Status']),
            createdAt: str(t['createdAt'] ?? t['CreatedAt']),
            updatedAt: (t['updatedAt'] ?? t['UpdatedAt']) as string | null | undefined,
          };
        })()
      : null,
    summary: normalizeTeardownLogSummary(summaryRaw),
    lines: linesRaw.map(normalizeTeardownLogLine),
    parts: partsRaw.map((item) => {
      const p = (item ?? {}) as Record<string, unknown>;
      return {
        publicId: str(p['publicId'] ?? p['PublicId']),
        productNameAr: str(p['productNameAr'] ?? p['ProductNameAr']),
        productNameEn: str(p['productNameEn'] ?? p['ProductNameEn']),
        qty: num(p['qty'] ?? p['Qty']),
        unitPrice: num(p['unitPrice'] ?? p['UnitPrice']),
        lineTotal: num(p['lineTotal'] ?? p['LineTotal']),
        consumed: Boolean(p['consumed'] ?? p['Consumed']),
      };
    }),
    comments: commentsRaw.map(normalizeComment),
    attachments: attachmentsRaw.map((item) => {
      const a = (item ?? {}) as Record<string, unknown>;
      return {
        publicId: str(a['publicId'] ?? a['PublicId']),
        workOrderPublicId: str(r['workOrderPublicId'] ?? r['WorkOrderPublicId']),
        attachmentType: num(a['attachmentType'] ?? a['AttachmentType']),
        fileName: str(a['fileName'] ?? a['FileName']),
        filePath: str(a['filePath'] ?? a['FilePath']),
        fileSize: num(a['fileSize'] ?? a['FileSize']),
        caption: (a['caption'] ?? a['Caption']) as string | null | undefined,
        uploadedAt: str(a['uploadedAt'] ?? a['UploadedAt']),
      };
    }),
  };
}
