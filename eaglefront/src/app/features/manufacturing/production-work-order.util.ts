import type { BomRoutingNoteDto } from '../../core/manufacturing/bom-routing.model';
import type { BomRoutingOperationDetailDto } from '../../core/manufacturing/bom.model';
import {
  ProductionOrderStatus,
  ProductionWorkOrderStatus,
  type ProductionOrderStatusValue,
  type ProductionOrderTimelineEventDto,
  type ProductionWorkOrderDto,
  type ProductionWorkOrderStatusValue,
} from '../../core/manufacturing/production-order.model';

export interface OperationHoursRow {
  plannedHours: number;
  actualHours: number;
  progressPercent: number;
  isOverdue: boolean;
}

export interface OrderHoursSummary {
  plannedHours: number;
  actualHours: number;
  progressPercent: number;
}

export interface OperationsTimelineSegment {
  sequenceNo: number;
  label: string;
  plannedFlex: number;
  actualPercent: number;
  status: ProductionWorkOrderStatusValue;
}

export interface LocalOeeMetrics {
  availability: number;
  performance: number;
  quality: number;
}

export interface ProductionNoteItem {
  id: string;
  text: string;
  kind: 'critical' | 'general';
}

export function productionWorkOrderStatusLabelKey(status: ProductionWorkOrderStatusValue): string {
  return `manufacturingProductionOrderDetail.workOrderStatus.${status}`;
}

export function productionWorkOrderStatusBadgeClass(status: ProductionWorkOrderStatusValue): string {
  switch (status) {
    case ProductionWorkOrderStatus.Pending:
      return 'mpod-wo-pill--pending';
    case ProductionWorkOrderStatus.InProgress:
      return 'mpod-wo-pill--in-progress';
    case ProductionWorkOrderStatus.Paused:
      return 'mpod-wo-pill--paused';
    case ProductionWorkOrderStatus.Done:
      return 'mpod-wo-pill--done';
    default:
      return 'mpod-wo-pill--pending';
  }
}

export function computePlannedOperationHours(
  routingOp: Pick<BomRoutingOperationDetailDto, 'setupTimeMinutes' | 'runTimeMinutesPerUnit'>,
  plannedQty: number,
): number {
  const minutes = routingOp.setupTimeMinutes + routingOp.runTimeMinutesPerUnit * plannedQty;
  return minutes / 60;
}

export function computeActualOperationHours(
  workOrder: Pick<ProductionWorkOrderDto, 'actualDurationMinutes' | 'startedAt' | 'finishedAt' | 'status'>,
): number {
  if (workOrder.actualDurationMinutes != null && workOrder.actualDurationMinutes > 0) {
    return workOrder.actualDurationMinutes / 60;
  }
  if (workOrder.startedAt && workOrder.finishedAt) {
    const start = Date.parse(workOrder.startedAt);
    const end = Date.parse(workOrder.finishedAt);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
      return (end - start) / 3_600_000;
    }
  }
  if (
    workOrder.startedAt &&
    (workOrder.status === ProductionWorkOrderStatus.InProgress ||
      workOrder.status === ProductionWorkOrderStatus.Paused)
  ) {
    const start = Date.parse(workOrder.startedAt);
    if (!Number.isNaN(start)) {
      return (Date.now() - start) / 3_600_000;
    }
  }
  return 0;
}

export function computeOperationProgress(
  workOrder: Pick<ProductionWorkOrderDto, 'status' | 'actualDurationMinutes' | 'startedAt' | 'finishedAt'>,
  plannedHours: number,
): number {
  if (workOrder.status === ProductionWorkOrderStatus.Done) {
    return 100;
  }
  if (workOrder.status === ProductionWorkOrderStatus.Pending) {
    return 0;
  }
  if (plannedHours <= 0) {
    return workOrder.status === ProductionWorkOrderStatus.InProgress ? 50 : 0;
  }
  const actualHours = computeActualOperationHours(workOrder);
  return Math.min(100, Math.round((actualHours / plannedHours) * 100));
}

export function computeOrderProgress(workOrders: ProductionWorkOrderDto[]): number {
  if (workOrders.length === 0) {
    return 0;
  }
  const done = workOrders.filter((w) => w.status === ProductionWorkOrderStatus.Done).length;
  return Math.round((done / workOrders.length) * 100);
}

export function findRoutingOperation(
  routingOps: BomRoutingOperationDetailDto[],
  workOrder: ProductionWorkOrderDto,
): BomRoutingOperationDetailDto | undefined {
  return routingOps.find((op) => op.sequenceNo === workOrder.sequenceNo);
}

export function computeOperationHoursRow(
  workOrder: ProductionWorkOrderDto,
  routingOp: BomRoutingOperationDetailDto | undefined,
  plannedQty: number,
): OperationHoursRow {
  const plannedHours = routingOp ? computePlannedOperationHours(routingOp, plannedQty) : 0;
  const actualHours = computeActualOperationHours(workOrder);
  const progressPercent = computeOperationProgress(workOrder, plannedHours);
  const isOverdue =
    plannedHours > 0 &&
    actualHours > plannedHours &&
    workOrder.status !== ProductionWorkOrderStatus.Done;
  return { plannedHours, actualHours, progressPercent, isOverdue };
}

export function computeOrderHoursSummary(
  routingOps: BomRoutingOperationDetailDto[],
  workOrders: ProductionWorkOrderDto[],
  plannedQty: number,
): OrderHoursSummary {
  let plannedHours = 0;
  let actualHours = 0;

  for (const wo of workOrders) {
    const routing = findRoutingOperation(routingOps, wo);
    plannedHours += routing ? computePlannedOperationHours(routing, plannedQty) : 0;
    actualHours += computeActualOperationHours(wo);
  }

  if (plannedHours <= 0 && routingOps.length > 0) {
    plannedHours = routingOps.reduce(
      (sum, op) => sum + computePlannedOperationHours(op, plannedQty),
      0,
    );
  }

  const progressPercent =
    plannedHours > 0 ? Math.min(100, Math.round((actualHours / plannedHours) * 100)) : computeOrderProgress(workOrders);

  return { plannedHours, actualHours, progressPercent };
}

export function buildOperationsTimelineSegments(
  workOrders: ProductionWorkOrderDto[],
  routingOps: BomRoutingOperationDetailDto[],
  plannedQty: number,
  lang: 'ar' | 'en',
): OperationsTimelineSegment[] {
  const sorted = [...workOrders].sort((a, b) => a.sequenceNo - b.sequenceNo);
  if (sorted.length === 0) {
    return [];
  }

  const plannedHoursList = sorted.map((wo) => {
    const routing = findRoutingOperation(routingOps, wo);
    return routing ? computePlannedOperationHours(routing, plannedQty) : 1;
  });
  const totalPlanned = plannedHoursList.reduce((a, b) => a + b, 0) || sorted.length;

  return sorted.map((wo, index) => {
    const name = lang === 'en' ? wo.operationNameEn : wo.operationNameAr;
    const plannedHours = plannedHoursList[index] ?? 1;
    const progress = computeOperationProgress(wo, plannedHours);
    return {
      sequenceNo: wo.sequenceNo,
      label: name || `OP-${wo.sequenceNo}`,
      plannedFlex: Math.max(0.5, plannedHours / totalPlanned),
      actualPercent: progress,
      status: wo.status,
    };
  });
}

export function computeLocalOeeMetrics(
  workOrders: ProductionWorkOrderDto[],
  plannedQty: number,
  actualProducedQty: number,
): LocalOeeMetrics {
  const total = workOrders.length;
  if (total === 0) {
    return { availability: 0, performance: 0, quality: 0 };
  }

  const done = workOrders.filter((w) => w.status === ProductionWorkOrderStatus.Done).length;
  const active = workOrders.filter(
    (w) =>
      w.status === ProductionWorkOrderStatus.InProgress || w.status === ProductionWorkOrderStatus.Paused,
  ).length;
  const availability = Math.round(((done + active * 0.5) / total) * 100);

  const performance =
    plannedQty > 0 ? Math.min(100, Math.round((actualProducedQty / plannedQty) * 100)) : computeOrderProgress(workOrders);

  const paused = workOrders.filter((w) => w.status === ProductionWorkOrderStatus.Paused).length;
  const quality = Math.max(0, Math.min(100, Math.round(100 - (paused / total) * 25)));

  return { availability, performance, quality };
}

export function buildProductionNotes(
  routingNotes: BomRoutingNoteDto[],
  timelineEvents: ProductionOrderTimelineEventDto[],
  workOrders: ProductionWorkOrderDto[],
  lang: 'ar' | 'en',
): ProductionNoteItem[] {
  const notes: ProductionNoteItem[] = [];

  for (const wo of workOrders) {
    if (wo.status !== ProductionWorkOrderStatus.Paused) {
      continue;
    }
    const name = lang === 'en' ? wo.operationNameEn : wo.operationNameAr;
    notes.push({
      id: `wo-paused-${wo.publicId}`,
      text: lang === 'en'
        ? `Operation paused: ${name || wo.sequenceNo}`
        : `عائق فني - العملية ${wo.sequenceNo}: ${name || '—'}`,
      kind: 'critical',
    });
  }

  for (const note of routingNotes) {
    notes.push({
      id: `routing-${note.publicId || note.sortOrder}`,
      text: lang === 'en' ? note.textEn : note.textAr,
      kind: note.accentKind === 1 ? 'critical' : 'general',
    });
  }

  for (const event of timelineEvents.slice(0, 5)) {
    if (!event.description?.trim()) {
      continue;
    }
    notes.push({
      id: `timeline-${event.occurredAt}-${event.eventType}`,
      text: event.description,
      kind: 'general',
    });
  }

  return notes.slice(0, 8);
}

export function canStartWorkOrder(
  status: ProductionWorkOrderStatusValue,
  orderStatus: ProductionOrderStatusValue,
): boolean {
  return (
    status === ProductionWorkOrderStatus.Pending &&
    (orderStatus === ProductionOrderStatus.Released || orderStatus === ProductionOrderStatus.InProgress)
  );
}

export function canPauseWorkOrder(status: ProductionWorkOrderStatusValue): boolean {
  return status === ProductionWorkOrderStatus.InProgress;
}

export function canResumeWorkOrder(status: ProductionWorkOrderStatusValue): boolean {
  return status === ProductionWorkOrderStatus.Paused;
}

export function canCompleteWorkOrder(status: ProductionWorkOrderStatusValue): boolean {
  return (
    status === ProductionWorkOrderStatus.InProgress || status === ProductionWorkOrderStatus.Paused
  );
}

export function formatHours(hours: number, lang: 'ar' | 'en'): string {
  const value = hours.toFixed(1);
  return lang === 'en' ? `${value}h` : `${value} ساعة`;
}

export function workCenterName(
  row: Pick<ProductionWorkOrderDto, 'workCenterNameAr' | 'workCenterNameEn' | 'workCenterCode'>,
  lang: 'ar' | 'en',
): string {
  const name = lang === 'en' ? row.workCenterNameEn : row.workCenterNameAr;
  return name?.trim() || row.workCenterCode;
}
