import {
  ProductionOrderStatus,
  TraceabilityNodeKind,
  type ProductionOrderDetailDto,
  type ProductionOrderStatusValue,
  type ProductionOrderTimelineEventDto,
  type ProductionOrderTraceabilityDto,
  type TraceabilityNodeKindValue,
} from '../../core/manufacturing/production-order.model';
import { formatProductionOrderDate } from './production-order.util';

export type TraceabilityMovementStatus = 'completed' | 'pending';

export interface TraceabilitySummary {
  finalBatchNo: string;
  endDateLabel: string;
  complianceLabelKey: 'manufacturingProductionOrderDetail.traceComplianceCompliant' | 'manufacturingProductionOrderDetail.traceCompliancePending';
  levelCount: number;
}

export interface TraceabilityGraphNode {
  id: string;
  batchPublicId: string;
  batchNo: string;
  productCode: string;
  productName: string;
  qty: number;
  nodeKind: TraceabilityNodeKindValue;
  column: 'raw' | 'semi' | 'fg';
}

export interface TraceabilityGraphEdge {
  fromId: string;
  toId: string;
}

export interface TraceabilityGraphView {
  nodes: TraceabilityGraphNode[];
  edges: TraceabilityGraphEdge[];
}

export interface TraceabilityMovementRow {
  id: string;
  materialName: string;
  batchNo: string;
  qty: number;
  source: string;
  usedAtLabel: string;
  status: TraceabilityMovementStatus;
  batchPublicId: string;
}

export interface TraceabilityAlert {
  id: string;
  batchNo: string;
  messageKey: 'manufacturingProductionOrderDetail.traceAlertExpiry';
  messageParams: Record<string, string>;
}

export interface TraceabilityInspectorDetails {
  productCode: string;
  productName: string;
  batchNo: string;
  sourceWarehouseCode: string;
  usedAtLabel: string;
  expiryDateLabel: string;
  qty: number;
}

export interface TraceabilityAuditEntry {
  id: string;
  title: string;
  subtitle: string;
}

const EXPIRY_ALERT_DAYS = 30;

export function buildTraceabilitySummary(
  rows: ProductionOrderTraceabilityDto[],
  detail: ProductionOrderDetailDto | null,
  lang: 'ar' | 'en',
): TraceabilitySummary {
  const fgRow = rows.find((r) => r.nodeKind === TraceabilityNodeKind.FinishedGood);
  const linkedRow = rows.find((r) => r.parentBatchNo);
  const finalBatchNo =
    linkedRow?.parentBatchNo ??
    fgRow?.componentBatchNo ??
    rows[0]?.parentBatchNo ??
    '—';

  const endDate =
    detail?.actualEndAt ??
    detail?.plannedEndDate ??
    null;

  const maxLevel = rows.reduce((max, r) => Math.max(max, r.genealogyLevel), 0);
  const levelCount = Math.max(maxLevel, rows.length > 0 ? 1 : 0);

  return {
    finalBatchNo,
    endDateLabel: endDate ? formatProductionOrderDate(endDate, lang) : '—',
    complianceLabelKey: isCompliantStatus(detail?.status)
      ? 'manufacturingProductionOrderDetail.traceComplianceCompliant'
      : 'manufacturingProductionOrderDetail.traceCompliancePending',
    levelCount,
  };
}

export function buildTraceabilityGraph(
  rows: ProductionOrderTraceabilityDto[],
  lang: 'ar' | 'en',
  finishedGood?: { productCode: string; productNameAr: string; productNameEn: string } | null,
): TraceabilityGraphView {
  const nodeMap = new Map<string, TraceabilityGraphNode>();

  const upsertNode = (
    batchPublicId: string,
    batchNo: string,
    productCode: string,
    productNameAr: string,
    productNameEn: string,
    qty: number,
    nodeKind: TraceabilityNodeKindValue,
  ): TraceabilityGraphNode => {
    const existing = nodeMap.get(batchPublicId);
    if (existing) {
      existing.qty = Math.max(existing.qty, qty);
      return existing;
    }
    const column =
      nodeKind === TraceabilityNodeKind.FinishedGood
        ? 'fg'
        : nodeKind === TraceabilityNodeKind.SemiFinished
          ? 'semi'
          : 'raw';
    const node: TraceabilityGraphNode = {
      id: batchPublicId,
      batchPublicId,
      batchNo: batchNo || batchPublicId.slice(0, 8),
      productCode,
      productName: lang === 'en' ? productNameEn : productNameAr,
      qty,
      nodeKind,
      column,
    };
    nodeMap.set(batchPublicId, node);
    return node;
  };

  for (const row of rows) {
    upsertNode(
      row.componentBatchPublicId,
      row.componentBatchNo,
      row.componentProductCode,
      row.componentProductNameAr,
      row.componentProductNameEn,
      row.qty,
      row.nodeKind,
    );

    if (row.parentBatchPublicId) {
      upsertNode(
        row.parentBatchPublicId,
        row.parentBatchNo ?? row.parentBatchPublicId.slice(0, 8),
        finishedGood?.productCode ?? 'FG',
        finishedGood?.productNameAr ?? row.parentBatchNo ?? 'FG',
        finishedGood?.productNameEn ?? row.parentBatchNo ?? 'FG',
        row.qty,
        TraceabilityNodeKind.FinishedGood,
      );
    }
  }

  const edges: TraceabilityGraphEdge[] = [];
  for (const row of rows) {
    if (!row.parentBatchPublicId) {
      continue;
    }
    edges.push({
      fromId: row.componentBatchPublicId,
      toId: row.parentBatchPublicId,
    });
  }

  return {
    nodes: [...nodeMap.values()].sort((a, b) => {
      const order = { raw: 0, semi: 1, fg: 2 };
      return order[a.column] - order[b.column] || a.batchNo.localeCompare(b.batchNo);
    }),
    edges,
  };
}

export function buildTraceabilityMovementRows(
  rows: ProductionOrderTraceabilityDto[],
  lang: 'ar' | 'en',
  statusFilter: TraceabilityMovementStatus | 'all',
): TraceabilityMovementRow[] {
  const mapped = rows.map((row, index) => {
    const status: TraceabilityMovementStatus = row.usedAt ? 'completed' : 'pending';
    return {
      id: `${row.componentBatchPublicId}-${row.parentBatchPublicId ?? 'root'}-${index}`,
      materialName: lang === 'en' ? row.componentProductNameEn : row.componentProductNameAr,
      batchNo: row.componentBatchNo || row.componentBatchPublicId.slice(0, 8),
      qty: row.qty,
      source: row.sourceWarehouseCode || '—',
      usedAtLabel: row.usedAt ? formatProductionOrderDate(row.usedAt, lang) : '—',
      status,
      batchPublicId: row.componentBatchPublicId,
    };
  });

  if (statusFilter === 'all') {
    return mapped;
  }
  return mapped.filter((r) => r.status === statusFilter);
}

export function buildTraceabilityAlerts(rows: ProductionOrderTraceabilityDto[]): TraceabilityAlert[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const alerts: TraceabilityAlert[] = [];

  for (const row of rows) {
    if (!row.componentBatchExpiryDate) {
      continue;
    }
    const expiry = new Date(row.componentBatchExpiryDate);
    if (Number.isNaN(expiry.getTime())) {
      continue;
    }
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= EXPIRY_ALERT_DAYS) {
      alerts.push({
        id: `expiry-${row.componentBatchPublicId}`,
        batchNo: row.componentBatchNo || row.componentBatchPublicId.slice(0, 8),
        messageKey: 'manufacturingProductionOrderDetail.traceAlertExpiry',
        messageParams: {
          batchNo: row.componentBatchNo || row.componentBatchPublicId.slice(0, 8),
          days: String(Math.max(diffDays, 0)),
        },
      });
    }
  }

  return alerts;
}

export function buildTraceabilityInspector(
  row: ProductionOrderTraceabilityDto | null,
  lang: 'ar' | 'en',
): TraceabilityInspectorDetails | null {
  if (!row) {
    return null;
  }
  return {
    productCode: row.componentProductCode,
    productName: lang === 'en' ? row.componentProductNameEn : row.componentProductNameAr,
    batchNo: row.componentBatchNo || row.componentBatchPublicId.slice(0, 8),
    sourceWarehouseCode: row.sourceWarehouseCode || '—',
    usedAtLabel: row.usedAt ? formatProductionOrderDate(row.usedAt, lang) : '—',
    expiryDateLabel: row.componentBatchExpiryDate
      ? formatProductionOrderDate(row.componentBatchExpiryDate, lang)
      : '—',
    qty: row.qty,
  };
}

export function buildTraceabilityAuditEntries(
  events: ProductionOrderTimelineEventDto[],
  lang: 'ar' | 'en',
): TraceabilityAuditEntry[] {
  return events.slice(-6).reverse().map((event, index) => ({
    id: `${event.eventType}-${index}-${event.occurredAt}`,
    title: localizeEventType(event.eventType, lang),
    subtitle: `${formatProductionOrderDate(event.occurredAt, lang)} — ${event.description}`,
  }));
}

export function findTraceabilityRowByBatchId(
  rows: ProductionOrderTraceabilityDto[],
  batchPublicId: string,
): ProductionOrderTraceabilityDto | null {
  return (
    rows.find((r) => r.componentBatchPublicId === batchPublicId) ??
    rows.find((r) => r.parentBatchPublicId === batchPublicId) ??
    null
  );
}

function isCompliantStatus(status: ProductionOrderStatusValue | undefined): boolean {
  return (
    status === ProductionOrderStatus.Completed ||
    status === ProductionOrderStatus.Closed
  );
}

function localizeEventType(eventType: string, lang: 'ar' | 'en'): string {
  const map: Record<string, { ar: string; en: string }> = {
    Created: { ar: 'إنشاء الأمر', en: 'Order created' },
    Started: { ar: 'بدء الإنتاج', en: 'Production started' },
    MaterialIssue: { ar: 'صرف مواد', en: 'Material issue' },
    Receipt: { ar: 'استلام إنتاج', en: 'Production receipt' },
    WorkOrderCompleted: { ar: 'اكتمال عملية', en: 'Operation completed' },
    Completed: { ar: 'اكتمال الأمر', en: 'Order completed' },
  };
  const entry = map[eventType];
  if (!entry) {
    return eventType;
  }
  return lang === 'en' ? entry.en : entry.ar;
}
