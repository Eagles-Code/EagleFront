import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ProductionOrderDetailTab,
  ProductionOrderStatus,
  ProductionWorkOrderStatus,
  type ConfirmProductionOrderResultDto,
  type ProductionComponentShortageDto,
  type ProductionOrderComponentDto,
  type ProductionOrderCostDto,
  type ProductionOrderCostAnalysisDto,
  type ProductionOrderCostCategoryRowDto,
  type ProductionOrderCostSubLabelDto,
  ProductionCostCategoryKind,
  ProductionCostCategoryStatus,
  type ProductionCostCategoryKindValue,
  type ProductionCostCategoryStatusValue,
  type ProductionOrderDetailDto,
  type ProductionOrderKanbanCardDto,
  type ProductionOrderKanbanColumnDto,
  type ProductionOrderListItemDto,
  type ProductionOrderStatusValue,
  type ProductionOrderTimelineEventDto,
  type ProductionOrderTraceabilityDto,
  TraceabilityNodeKind,
  type ProductionWorkOrderDto,
  type ProductionWorkOrderStatusValue,
} from './production-order.model';
import { extractCreatedPublicId } from './bom-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function optionalStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return null;
  }
  const s = String(v).trim();
  return s ? s : null;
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

function int(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  return Math.trunc(num(o, camel, pascal, fallback));
}

function guid(o: Record<string, unknown>, camel: string, pascal: string): string {
  const raw = str(o, camel, pascal);
  return normalizeGuidString(raw) || raw;
}

function optionalGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = optionalStr(o, camel, pascal);
  if (!raw) {
    return null;
  }
  return normalizeGuidString(raw) || raw;
}

function rowVersion(o: Record<string, unknown>): string | null {
  const v = o['rowVersion'] ?? o['RowVersion'];
  if (v === null || v === undefined) {
    return null;
  }
  if (typeof v === 'string' && v.trim()) {
    return v.trim();
  }
  if (Array.isArray(v)) {
    return btoa(String.fromCharCode(...(v as number[])));
  }
  return String(v);
}

const STATUS_VALUES = [
  ProductionOrderStatus.Draft,
  ProductionOrderStatus.Confirmed,
  ProductionOrderStatus.Released,
  ProductionOrderStatus.InProgress,
  ProductionOrderStatus.Completed,
  ProductionOrderStatus.Closed,
  ProductionOrderStatus.Cancelled,
] as const;

const WORK_ORDER_STATUS_VALUES = [
  ProductionWorkOrderStatus.Pending,
  ProductionWorkOrderStatus.InProgress,
  ProductionWorkOrderStatus.Paused,
  ProductionWorkOrderStatus.Done,
] as const;

function enumStatus(raw: number): ProductionOrderStatusValue {
  return STATUS_VALUES.includes(raw as ProductionOrderStatusValue)
    ? (raw as ProductionOrderStatusValue)
    : ProductionOrderStatus.Draft;
}

function enumWorkOrderStatus(raw: number): ProductionWorkOrderStatusValue {
  return WORK_ORDER_STATUS_VALUES.includes(raw as ProductionWorkOrderStatusValue)
    ? (raw as ProductionWorkOrderStatusValue)
    : ProductionWorkOrderStatus.Pending;
}

export function normalizeProductionOrderListItem(raw: unknown): ProductionOrderListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: enumStatus(int(o, 'status', 'Status', ProductionOrderStatus.Draft)),
    branchPublicId: guid(o, 'branchPublicId', 'BranchPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    plannedQty: num(o, 'plannedQty', 'PlannedQty', 0),
    actualProducedQty: num(o, 'actualProducedQty', 'ActualProducedQty', 0),
    plannedStartDate: optionalStr(o, 'plannedStartDate', 'PlannedStartDate'),
    plannedEndDate: optionalStr(o, 'plannedEndDate', 'PlannedEndDate'),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
    isReversal: bool(o, 'isReversal', 'IsReversal', false),
  };
}

function normalizeComponent(raw: unknown): ProductionOrderComponentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const plannedQty = num(o, 'plannedQty', 'PlannedQty', 0);
  const issuedQty = num(o, 'issuedQty', 'IssuedQty', 0);
  const remainingRaw = o['remainingQty'] ?? o['RemainingQty'];
  const remainingQty =
    remainingRaw !== null && remainingRaw !== undefined
      ? num(o, 'remainingQty', 'RemainingQty', Math.max(0, plannedQty - issuedQty))
      : Math.max(0, plannedQty - issuedQty);

  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    componentProductPublicId: guid(o, 'componentProductPublicId', 'ComponentProductPublicId'),
    componentVariantPublicId: optionalGuid(o, 'componentVariantPublicId', 'ComponentVariantPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    plannedQty,
    issuedQty,
    remainingQty,
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    isByProduct: bool(o, 'isByProduct', 'IsByProduct', false),
    costSharePercentage: num(o, 'costSharePercentage', 'CostSharePercentage', 0),
    destinationWarehousePublicId: optionalGuid(
      o,
      'destinationWarehousePublicId',
      'DestinationWarehousePublicId',
    ),
    destinationWarehouseCode: str(o, 'destinationWarehouseCode', 'DestinationWarehouseCode'),
    destinationWarehouseNameAr: str(o, 'destinationWarehouseNameAr', 'DestinationWarehouseNameAr'),
    destinationWarehouseNameEn: str(o, 'destinationWarehouseNameEn', 'DestinationWarehouseNameEn'),
    unitCode: str(o, 'unitCode', 'UnitCode'),
  };
}

function normalizeWorkOrder(raw: unknown): ProductionWorkOrderDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const durationRaw = o['actualDurationMinutes'] ?? o['ActualDurationMinutes'];
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    sequenceNo: int(o, 'sequenceNo', 'SequenceNo', 0),
    operationNameAr: str(o, 'operationNameAr', 'OperationNameAr'),
    operationNameEn: str(o, 'operationNameEn', 'OperationNameEn'),
    workCenterPublicId: guid(o, 'workCenterPublicId', 'WorkCenterPublicId'),
    workCenterCode: str(o, 'workCenterCode', 'WorkCenterCode'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    status: enumWorkOrderStatus(int(o, 'status', 'Status', ProductionWorkOrderStatus.Pending)),
    startedAt: optionalStr(o, 'startedAt', 'StartedAt'),
    finishedAt: optionalStr(o, 'finishedAt', 'FinishedAt'),
    actualDurationMinutes:
      durationRaw === null || durationRaw === undefined
        ? null
        : int(o, 'actualDurationMinutes', 'ActualDurationMinutes', 0),
  };
}

export function normalizeProductionOrderDetail(raw: unknown): ProductionOrderDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawComponents = o['components'] ?? o['Components'];
  const rawWorkOrders = o['workOrders'] ?? o['WorkOrders'];

  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: enumStatus(int(o, 'status', 'Status', ProductionOrderStatus.Draft)),
    branchPublicId: guid(o, 'branchPublicId', 'BranchPublicId'),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productVariantPublicId: optionalGuid(o, 'productVariantPublicId', 'ProductVariantPublicId'),
    bomPublicId: guid(o, 'bomPublicId', 'BomPublicId'),
    bomVersion: int(o, 'bomVersion', 'BomVersion', 1),
    sourceWarehousePublicId: guid(o, 'sourceWarehousePublicId', 'SourceWarehousePublicId'),
    targetWarehousePublicId: guid(o, 'targetWarehousePublicId', 'TargetWarehousePublicId'),
    plannedQty: num(o, 'plannedQty', 'PlannedQty', 0),
    actualProducedQty: num(o, 'actualProducedQty', 'ActualProducedQty', 0),
    plannedStartDate: optionalStr(o, 'plannedStartDate', 'PlannedStartDate'),
    plannedEndDate: optionalStr(o, 'plannedEndDate', 'PlannedEndDate'),
    actualStartAt: optionalStr(o, 'actualStartAt', 'ActualStartAt'),
    actualEndAt: optionalStr(o, 'actualEndAt', 'ActualEndAt'),
    costCenterPublicId: optionalGuid(o, 'costCenterPublicId', 'CostCenterPublicId'),
    isReversal: bool(o, 'isReversal', 'IsReversal', false),
    isAutoGenerated: bool(o, 'isAutoGenerated', 'IsAutoGenerated', false),
    originProductionOrderPublicId: optionalGuid(
      o,
      'originProductionOrderPublicId',
      'OriginProductionOrderPublicId',
    ),
    rowVersion: rowVersion(o),
    components: Array.isArray(rawComponents) ? rawComponents.map(normalizeComponent) : [],
    workOrders: Array.isArray(rawWorkOrders) ? rawWorkOrders.map(normalizeWorkOrder) : [],
  };
}

export function normalizeProductionOrderCost(raw: unknown): ProductionOrderCostDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    materialCost: num(o, 'materialCost', 'MaterialCost', 0),
    laborCost: num(o, 'laborCost', 'LaborCost', 0),
    overheadCost: num(o, 'overheadCost', 'OverheadCost', 0),
    byProductCredit: num(o, 'byProductCredit', 'ByProductCredit', 0),
    totalWipCost: num(o, 'totalWipCost', 'TotalWipCost', 0),
    receivedCost: num(o, 'receivedCost', 'ReceivedCost', 0),
    varianceAmount: num(o, 'varianceAmount', 'VarianceAmount', 0),
  };
}

function normalizeCostSubLabel(raw: unknown): ProductionOrderCostSubLabelDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
  };
}

function normalizeCostCategoryKind(raw: number): ProductionCostCategoryKindValue {
  if (raw === ProductionCostCategoryKind.Labor) {
    return ProductionCostCategoryKind.Labor;
  }
  if (raw === ProductionCostCategoryKind.Overhead) {
    return ProductionCostCategoryKind.Overhead;
  }
  return ProductionCostCategoryKind.Material;
}

function normalizeCostCategoryStatus(raw: number): ProductionCostCategoryStatusValue {
  if (raw === ProductionCostCategoryStatus.Caution) {
    return ProductionCostCategoryStatus.Caution;
  }
  if (raw === ProductionCostCategoryStatus.OverBudget) {
    return ProductionCostCategoryStatus.OverBudget;
  }
  return ProductionCostCategoryStatus.OnTrack;
}

function normalizeCostCategoryRow(raw: unknown): ProductionOrderCostCategoryRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSubLabels = o['subLabels'] ?? o['SubLabels'];
  return {
    kind: normalizeCostCategoryKind(int(o, 'kind', 'Kind', ProductionCostCategoryKind.Material)),
    plannedValue: num(o, 'plannedValue', 'PlannedValue', 0),
    actualValue: num(o, 'actualValue', 'ActualValue', 0),
    varianceAmount: num(o, 'varianceAmount', 'VarianceAmount', 0),
    utilizationPercent: num(o, 'utilizationPercent', 'UtilizationPercent', 0),
    status: normalizeCostCategoryStatus(
      int(o, 'status', 'Status', ProductionCostCategoryStatus.OnTrack),
    ),
    subLabels: Array.isArray(rawSubLabels) ? rawSubLabels.map(normalizeCostSubLabel) : [],
  };
}

export function normalizeProductionOrderCostAnalysis(raw: unknown): ProductionOrderCostAnalysisDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const summaryRaw = (o['summary'] ?? o['Summary'] ?? {}) as Record<string, unknown>;
  const contextRaw = (o['context'] ?? o['Context'] ?? {}) as Record<string, unknown>;
  const insightsRaw = (o['insights'] ?? o['Insights'] ?? {}) as Record<string, unknown>;
  const rawCategories = o['categories'] ?? o['Categories'];
  const rawTrend = o['weeklyTrend'] ?? o['WeeklyTrend'];
  const rawParams = insightsRaw['params'] ?? insightsRaw['Params'];

  const params: Record<string, string> = {};
  if (rawParams && typeof rawParams === 'object') {
    for (const [key, value] of Object.entries(rawParams as Record<string, unknown>)) {
      params[key] = String(value ?? '');
    }
  }

  return {
    summary: {
      totalPlanned: num(summaryRaw, 'totalPlanned', 'TotalPlanned', 0),
      totalActual: num(summaryRaw, 'totalActual', 'TotalActual', 0),
      varianceAmount: num(summaryRaw, 'varianceAmount', 'VarianceAmount', 0),
      variancePercent: num(summaryRaw, 'variancePercent', 'VariancePercent', 0),
      thresholdPercent: num(summaryRaw, 'thresholdPercent', 'ThresholdPercent', 5),
      lastUpdatedAt: str(summaryRaw, 'lastUpdatedAt', 'LastUpdatedAt'),
      byProductCredit: num(summaryRaw, 'byProductCredit', 'ByProductCredit', 0),
      receivedCost: num(summaryRaw, 'receivedCost', 'ReceivedCost', 0),
    },
    categories: Array.isArray(rawCategories) ? rawCategories.map(normalizeCostCategoryRow) : [],
    weeklyTrend: Array.isArray(rawTrend)
      ? rawTrend.map((point) => {
          const p = (point && typeof point === 'object' ? point : {}) as Record<string, unknown>;
          return {
            weekLabel: str(p, 'weekLabel', 'WeekLabel'),
            plannedAmount: num(p, 'plannedAmount', 'PlannedAmount', 0),
            actualAmount: num(p, 'actualAmount', 'ActualAmount', 0),
          };
        })
      : [],
    context: {
      branchNameAr: str(contextRaw, 'branchNameAr', 'BranchNameAr'),
      branchNameEn: str(contextRaw, 'branchNameEn', 'BranchNameEn'),
      workCenterNameAr: str(contextRaw, 'workCenterNameAr', 'WorkCenterNameAr'),
      workCenterNameEn: str(contextRaw, 'workCenterNameEn', 'WorkCenterNameEn'),
      efficiencyPercent: num(contextRaw, 'efficiencyPercent', 'EfficiencyPercent', 0),
      wastePercent: num(contextRaw, 'wastePercent', 'WastePercent', 0),
    },
    insights: {
      insightKey: str(insightsRaw, 'insightKey', 'InsightKey'),
      params,
    },
  };
}

export function normalizeProductionOrderTimelineEvents(raw: unknown): ProductionOrderTimelineEventDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => {
    const o = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    return {
      occurredAt: str(o, 'occurredAt', 'OccurredAt'),
      eventType: str(o, 'eventType', 'EventType'),
      description: str(o, 'description', 'Description'),
    };
  });
}

export function normalizeProductionOrderTraceability(raw: unknown): ProductionOrderTraceabilityDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => {
    const o = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    const nodeKindRaw = int(o, 'nodeKind', 'NodeKind', TraceabilityNodeKind.Raw);
    const nodeKind =
      nodeKindRaw === TraceabilityNodeKind.SemiFinished
        ? TraceabilityNodeKind.SemiFinished
        : nodeKindRaw === TraceabilityNodeKind.FinishedGood
          ? TraceabilityNodeKind.FinishedGood
          : TraceabilityNodeKind.Raw;
    return {
      parentBatchPublicId: optionalGuid(o, 'parentBatchPublicId', 'ParentBatchPublicId'),
      parentBatchNo: optionalStr(o, 'parentBatchNo', 'ParentBatchNo'),
      componentBatchPublicId: guid(o, 'componentBatchPublicId', 'ComponentBatchPublicId'),
      componentBatchNo: str(o, 'componentBatchNo', 'ComponentBatchNo'),
      componentProductPublicId: guid(o, 'componentProductPublicId', 'ComponentProductPublicId'),
      componentProductCode: str(o, 'componentProductCode', 'ComponentProductCode'),
      componentProductNameAr: str(o, 'componentProductNameAr', 'ComponentProductNameAr'),
      componentProductNameEn: str(o, 'componentProductNameEn', 'ComponentProductNameEn'),
      qty: num(o, 'qty', 'Qty', 0),
      usedAt: optionalStr(o, 'usedAt', 'UsedAt'),
      componentBatchExpiryDate: optionalStr(o, 'componentBatchExpiryDate', 'ComponentBatchExpiryDate'),
      sourceWarehouseCode: str(o, 'sourceWarehouseCode', 'SourceWarehouseCode'),
      genealogyLevel: int(o, 'genealogyLevel', 'GenealogyLevel', 1),
      nodeKind,
    };
  });
}

function normalizeShortage(raw: unknown): ProductionComponentShortageDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    productId: guid(o, 'productId', 'ProductId'),
    productVariantPublicId: optionalGuid(o, 'productVariantPublicId', 'ProductVariantPublicId'),
    unitId: guid(o, 'unitId', 'UnitId'),
    requiredQty: num(o, 'requiredQty', 'RequiredQty', 0),
    availableQty: num(o, 'availableQty', 'AvailableQty', 0),
    shortageQty: num(o, 'shortageQty', 'ShortageQty', 0),
  };
}

export function normalizeConfirmProductionOrderResult(raw: unknown): ConfirmProductionOrderResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawShortages = o['shortages'] ?? o['Shortages'];
  return {
    hasShortages: bool(o, 'hasShortages', 'HasShortages', false),
    shortages: Array.isArray(rawShortages) ? rawShortages.map(normalizeShortage) : [],
  };
}

export function normalizePagedProductionOrderResult(
  raw: unknown,
): PagedResult<ProductionOrderListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeProductionOrderListItem(row));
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
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeProductionOrderListItem(row))
    : [];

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

function normalizeKanbanCard(raw: unknown): ProductionOrderKanbanCardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    plannedQty: num(o, 'plannedQty', 'PlannedQty', 0),
    actualProducedQty: num(o, 'actualProducedQty', 'ActualProducedQty', 0),
    plannedEndDate: optionalStr(o, 'plannedEndDate', 'PlannedEndDate'),
  };
}

export function normalizeProductionOrderKanbanColumns(raw: unknown): ProductionOrderKanbanColumnDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((col) => {
    const o = (col && typeof col === 'object' ? col : {}) as Record<string, unknown>;
    const rawCards = o['cards'] ?? o['Cards'];
    return {
      status: enumStatus(int(o, 'status', 'Status', ProductionOrderStatus.Draft)),
      cards: Array.isArray(rawCards) ? rawCards.map(normalizeKanbanCard) : [],
    };
  });
}

export function normalizeProductionOrderDetailTab(
  tab: number,
  raw: unknown,
):
  | ProductionOrderComponentDto[]
  | ProductionWorkOrderDto[]
  | ProductionOrderCostDto
  | ProductionOrderTimelineEventDto[]
  | ProductionOrderTraceabilityDto[] {
  switch (tab) {
    case ProductionOrderDetailTab.Operations:
      return Array.isArray(raw) ? raw.map(normalizeWorkOrder) : [];
    case ProductionOrderDetailTab.Costs:
      return normalizeProductionOrderCost(raw);
    case ProductionOrderDetailTab.Timeline:
      return normalizeProductionOrderTimelineEvents(raw);
    case ProductionOrderDetailTab.Traceability:
      return normalizeProductionOrderTraceability(raw);
    case ProductionOrderDetailTab.ByProducts:
    case ProductionOrderDetailTab.Components:
    default:
      return Array.isArray(raw) ? raw.map(normalizeComponent) : [];
  }
}

export { extractCreatedPublicId };
