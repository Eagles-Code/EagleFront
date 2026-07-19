import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  BomCostSimulatorCostDistributionDto,
  BomCostSimulatorInsightDto,
  BomCostSimulatorLineDto,
  BomCostSimulatorResultDto,
  BomCostSimulatorRoutingLineDto,
  BomCostSimulationDetailDto,
  BomCostSimulationListItemDto,
  BomDetailDto,
  BomLineDetailDto,
  BomListItemDto,
  BomRoutingOperationDetailDto,
  BomStatusValue,
  BomTypeValue,
  ExplodedBomLineDto,
  ResolvedBomDto,
} from './bom.model';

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

function optionalNum(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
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

function enumInt<T extends number>(o: Record<string, unknown>, camel: string, pascal: string, fallback: T): T {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  if (typeof v === 'number') {
    return v as T;
  }
  if (typeof v === 'string') {
    const n = Number(v);
    if (Number.isFinite(n)) {
      return n as T;
    }
    const map: Record<string, number> = {
      Production: 1,
      Kit: 2,
      Draft: 1,
      Approved: 2,
      Obsolete: 3,
    };
    if (map[v] !== undefined) {
      return map[v] as T;
    }
  }
  return fallback;
}

export function normalizeBomListItem(raw: unknown): BomListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: optionalGuid(o, 'productVariantPublicId', 'ProductVariantPublicId'),
    version: int(o, 'version', 'Version', 1),
    bomType: enumInt<BomTypeValue>(o, 'bomType', 'BomType', 1),
    status: enumInt<BomStatusValue>(o, 'status', 'Status', 1),
    yieldQty: num(o, 'yieldQty', 'YieldQty', 1),
    effectiveFrom: optionalStr(o, 'effectiveFrom', 'EffectiveFrom'),
    effectiveTo: optionalStr(o, 'effectiveTo', 'EffectiveTo'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

function normalizeBomLine(raw: unknown): BomLineDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    componentProductPublicId: guid(o, 'componentProductPublicId', 'ComponentProductPublicId'),
    componentProductCode: str(o, 'componentProductCode', 'ComponentProductCode'),
    componentProductNameAr: str(o, 'componentProductNameAr', 'ComponentProductNameAr'),
    componentProductNameEn: str(o, 'componentProductNameEn', 'ComponentProductNameEn'),
    componentVariantPublicId: optionalGuid(o, 'componentVariantPublicId', 'ComponentVariantPublicId'),
    qty: num(o, 'qty', 'Qty', 0),
    unitPublicId: guid(o, 'unitPublicId', 'UnitPublicId'),
    scrapPercentage: num(o, 'scrapPercentage', 'ScrapPercentage', 0),
    isByProduct: bool(o, 'isByProduct', 'IsByProduct', false),
    costSharePercentage: num(o, 'costSharePercentage', 'CostSharePercentage', 0),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
  };
}

export function normalizeBomOperation(raw: unknown): BomRoutingOperationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    sequenceNo: int(o, 'sequenceNo', 'SequenceNo', 10),
    workCenterPublicId: guid(o, 'workCenterPublicId', 'WorkCenterPublicId'),
    workCenterCode: str(o, 'workCenterCode', 'WorkCenterCode'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    setupTimeMinutes: int(o, 'setupTimeMinutes', 'SetupTimeMinutes', 0),
    runTimeMinutesPerUnit: num(o, 'runTimeMinutesPerUnit', 'RunTimeMinutesPerUnit', 0),
    status: enumInt(o, 'status', 'Status', 1),
  };
}

export function normalizeBomDetail(raw: unknown): BomDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawLines = o['lines'] ?? o['Lines'];
  const rawOps = o['operations'] ?? o['Operations'];
  const lines = Array.isArray(rawLines) ? rawLines.map((row) => normalizeBomLine(row)) : [];
  const operations = Array.isArray(rawOps) ? rawOps.map((row) => normalizeBomOperation(row)) : [];
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: optionalGuid(o, 'productVariantPublicId', 'ProductVariantPublicId'),
    version: int(o, 'version', 'Version', 1),
    bomType: enumInt<BomTypeValue>(o, 'bomType', 'BomType', 1),
    status: enumInt<BomStatusValue>(o, 'status', 'Status', 1),
    yieldQty: num(o, 'yieldQty', 'YieldQty', 1),
    yieldUnitPublicId: guid(o, 'yieldUnitPublicId', 'YieldUnitPublicId'),
    yieldUnitNameAr: str(o, 'yieldUnitNameAr', 'YieldUnitNameAr'),
    yieldUnitNameEn: str(o, 'yieldUnitNameEn', 'YieldUnitNameEn'),
    effectiveFrom: optionalStr(o, 'effectiveFrom', 'EffectiveFrom'),
    effectiveTo: optionalStr(o, 'effectiveTo', 'EffectiveTo'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    lines,
    operations,
  };
}

export function normalizePagedBomResult(raw: unknown): PagedResult<BomListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeBomListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeBomListItem(row)) : [];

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

export function normalizeExplodedBomLine(raw: unknown): ExplodedBomLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    componentProductPublicId: guid(o, 'componentProductPublicId', 'ComponentProductPublicId'),
    componentProductCode: str(o, 'componentProductCode', 'ComponentProductCode'),
    componentProductNameAr: str(o, 'componentProductNameAr', 'ComponentProductNameAr'),
    componentProductNameEn: str(o, 'componentProductNameEn', 'ComponentProductNameEn'),
    componentVariantPublicId: optionalGuid(o, 'componentVariantPublicId', 'ComponentVariantPublicId'),
    qty: num(o, 'qty', 'Qty', 0),
    unitPublicId: guid(o, 'unitPublicId', 'UnitPublicId'),
    isByProduct: bool(o, 'isByProduct', 'IsByProduct', false),
    costSharePercentage: num(o, 'costSharePercentage', 'CostSharePercentage', 0),
    level: int(o, 'level', 'Level', 0),
  };
}

export function normalizeExplodedBomLines(raw: unknown): ExplodedBomLineDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeExplodedBomLine(row));
}

function normalizeCostSimulatorLine(raw: unknown): BomCostSimulatorLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const statusRaw = int(o, 'inventoryStatus', 'InventoryStatus', 1);
  return {
    componentProductPublicId: guid(o, 'componentProductPublicId', 'ComponentProductPublicId'),
    componentProductCode: str(o, 'componentProductCode', 'ComponentProductCode'),
    componentProductNameAr: str(o, 'componentProductNameAr', 'ComponentProductNameAr'),
    componentProductNameEn: str(o, 'componentProductNameEn', 'ComponentProductNameEn'),
    qty: num(o, 'qty', 'Qty', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    extendedCost: num(o, 'extendedCost', 'ExtendedCost', 0),
    isByProduct: bool(o, 'isByProduct', 'IsByProduct', false),
    level: int(o, 'level', 'Level', 0),
    unitPublicId: optionalGuid(o, 'unitPublicId', 'UnitPublicId'),
    availableQty: optionalNum(o, 'availableQty', 'AvailableQty'),
    reorderQty: optionalNum(o, 'reorderQty', 'ReorderQty'),
    inventoryStatus: (statusRaw === 2 ? 2 : statusRaw === 3 ? 3 : 1) as BomCostSimulatorLineDto['inventoryStatus'],
  };
}

function normalizeCostSimulatorRoutingLine(raw: unknown): BomCostSimulatorRoutingLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    sequenceNo: int(o, 'sequenceNo', 'SequenceNo', 0),
    operationNameAr: str(o, 'operationNameAr', 'OperationNameAr'),
    operationNameEn: str(o, 'operationNameEn', 'OperationNameEn'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    plannedHours: num(o, 'plannedHours', 'PlannedHours', 0),
    hourlyLaborRate: num(o, 'hourlyLaborRate', 'HourlyLaborRate', 0),
    hourlyOverheadRate: num(o, 'hourlyOverheadRate', 'HourlyOverheadRate', 0),
    plannedLaborCost: num(o, 'plannedLaborCost', 'PlannedLaborCost', 0),
    plannedOverheadCost: num(o, 'plannedOverheadCost', 'PlannedOverheadCost', 0),
    totalOperationCost: num(o, 'totalOperationCost', 'TotalOperationCost', 0),
  };
}

function normalizeCostSimulatorDistribution(raw: unknown): BomCostSimulatorCostDistributionDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    materials: num(o, 'materials', 'Materials', 0),
    operations: num(o, 'operations', 'Operations', 0),
    waste: num(o, 'waste', 'Waste', 0),
  };
}

function normalizeCostSimulatorInsight(raw: unknown): BomCostSimulatorInsightDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kindRaw = int(o, 'kind', 'Kind', 1);
  const paramsRaw = o['params'] ?? o['Params'];
  const params: Record<string, string> = {};
  if (paramsRaw && typeof paramsRaw === 'object') {
    for (const [key, value] of Object.entries(paramsRaw as Record<string, unknown>)) {
      params[key] = String(value ?? '');
    }
  }
  return {
    kind: (kindRaw === 2 ? 2 : kindRaw === 3 ? 3 : 1) as BomCostSimulatorInsightDto['kind'],
    messageKey: str(o, 'messageKey', 'MessageKey'),
    params,
  };
}

export function normalizeBomCostSimulatorResult(raw: unknown): BomCostSimulatorResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawLines = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(rawLines) ? rawLines.map((row) => normalizeCostSimulatorLine(row)) : [];
  const rawRouting = o['routingLines'] ?? o['RoutingLines'];
  const routingLines = Array.isArray(rawRouting)
    ? rawRouting.map((row) => normalizeCostSimulatorRoutingLine(row))
    : [];
  const rawInsights = o['insights'] ?? o['Insights'];
  const insights = Array.isArray(rawInsights)
    ? rawInsights.map((row) => normalizeCostSimulatorInsight(row))
    : [];
  const distributionRaw = o['costDistribution'] ?? o['CostDistribution'];
  return {
    bomPublicId: guid(o, 'bomPublicId', 'BomPublicId'),
    bomVersion: int(o, 'bomVersion', 'BomVersion', 1),
    quantity: num(o, 'quantity', 'Quantity', 1),
    totalMaterialCost: num(o, 'totalMaterialCost', 'TotalMaterialCost', 0),
    totalLaborCost: num(o, 'totalLaborCost', 'TotalLaborCost', 0),
    totalOverheadCost: num(o, 'totalOverheadCost', 'TotalOverheadCost', 0),
    totalCost: num(o, 'totalCost', 'TotalCost', 0),
    lines,
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    yieldQty: num(o, 'yieldQty', 'YieldQty', 1),
    salePrice: num(o, 'salePrice', 'SalePrice', 0),
    theoreticalProfitMarginPercent: optionalNum(o, 'theoreticalProfitMarginPercent', 'TheoreticalProfitMarginPercent'),
    targetProfitMarginPercent: num(o, 'targetProfitMarginPercent', 'TargetProfitMarginPercent', 20),
    byProductCredit: num(o, 'byProductCredit', 'ByProductCredit', 0),
    unitCostPerFinishedGood: num(o, 'unitCostPerFinishedGood', 'UnitCostPerFinishedGood', 0),
    lastUpdatedAt: str(o, 'lastUpdatedAt', 'LastUpdatedAt'),
    routingLines,
    costDistribution: normalizeCostSimulatorDistribution(distributionRaw),
    insights,
    materialCostTrendPercent: optionalNum(o, 'materialCostTrendPercent', 'MaterialCostTrendPercent'),
  };
}

export function normalizeBomCostSimulationListItem(raw: unknown): BomCostSimulationListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    name: optionalStr(o, 'name', 'Name'),
    bomPublicId: guid(o, 'bomPublicId', 'BomPublicId'),
    bomVersion: int(o, 'bomVersion', 'BomVersion', 1),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    quantity: num(o, 'quantity', 'Quantity', 1),
    totalCost: num(o, 'totalCost', 'TotalCost', 0),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizePagedBomCostSimulationResult(raw: unknown): PagedResult<BomCostSimulationListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw)
    ? itemsRaw.map((row) => normalizeBomCostSimulationListItem(row))
    : [];
  const pageNumber = int(o, 'pageNumber', 'PageNumber', 1);
  const pageSize = int(o, 'pageSize', 'PageSize', 20);
  const totalCount = int(o, 'totalCount', 'TotalCount', items.length);
  const totalPagesRaw = o['totalPages'] ?? o['TotalPages'];
  const totalPages =
    typeof totalPagesRaw === 'number' && Number.isFinite(totalPagesRaw)
      ? totalPagesRaw
      : pageSize > 0
        ? Math.ceil(totalCount / pageSize)
        : 0;
  return {
    items,
    pageNumber,
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeBomCostSimulationDetail(raw: unknown): BomCostSimulationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const snapshotRaw = o['snapshot'] ?? o['Snapshot'];
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    name: optionalStr(o, 'name', 'Name'),
    branchPublicId: guid(o, 'branchPublicId', 'BranchPublicId'),
    bomPublicId: guid(o, 'bomPublicId', 'BomPublicId'),
    bomVersion: int(o, 'bomVersion', 'BomVersion', 1),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    quantity: num(o, 'quantity', 'Quantity', 1),
    asOfDate: optionalStr(o, 'asOfDate', 'AsOfDate'),
    snapshot: normalizeBomCostSimulatorResult(snapshotRaw),
    overridesJson: optionalStr(o, 'overridesJson', 'OverridesJson'),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizeResolvedBom(raw: unknown): ResolvedBomDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bomTypeRaw = int(o, 'bomType', 'BomType', 1);
  const statusRaw = int(o, 'status', 'Status', 2);
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productVariantPublicId: optionalGuid(o, 'productVariantPublicId', 'ProductVariantPublicId'),
    version: int(o, 'version', 'Version', 1),
    bomType: (bomTypeRaw === 2 ? 2 : 1) as BomTypeValue,
    status: (statusRaw === 1 ? 1 : statusRaw === 3 ? 3 : 2) as BomStatusValue,
    yieldQty: num(o, 'yieldQty', 'YieldQty', 1),
    yieldUnitPublicId: guid(o, 'yieldUnitPublicId', 'YieldUnitPublicId'),
    effectiveFrom: optionalStr(o, 'effectiveFrom', 'EffectiveFrom'),
    effectiveTo: optionalStr(o, 'effectiveTo', 'EffectiveTo'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function extractCreatedPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}
