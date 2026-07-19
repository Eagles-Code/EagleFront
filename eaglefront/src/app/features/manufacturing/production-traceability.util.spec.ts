import { describe, expect, it } from 'vitest';
import {
  ProductionOrderStatus,
  TraceabilityNodeKind,
  type ProductionOrderDetailDto,
  type ProductionOrderTraceabilityDto,
} from '../../core/manufacturing/production-order.model';
import {
  buildTraceabilityGraph,
  buildTraceabilityMovementRows,
  buildTraceabilitySummary,
} from './production-traceability.util';

const sampleRows: ProductionOrderTraceabilityDto[] = [
  {
    parentBatchPublicId: 'fg-batch-id',
    parentBatchNo: 'LOT-FG-8821',
    componentBatchPublicId: 'raw-batch-id',
    componentBatchNo: 'BH-112',
    componentProductPublicId: 'prod-1',
    componentProductCode: 'RM-9921',
    componentProductNameAr: 'حمض الهيالورونيك',
    componentProductNameEn: 'Hyaluronic Acid',
    qty: 120,
    usedAt: '2025-06-05T08:00:00Z',
    componentBatchExpiryDate: '2026-12-31',
    sourceWarehouseCode: 'WH-01',
    genealogyLevel: 1,
    nodeKind: TraceabilityNodeKind.Raw,
  },
];

const sampleDetail = {
  status: ProductionOrderStatus.Completed,
  plannedEndDate: '2025-06-15',
  actualEndAt: null,
} as ProductionOrderDetailDto;

describe('production-traceability.util', () => {
  it('builds summary KPIs from traceability rows', () => {
    const summary = buildTraceabilitySummary(sampleRows, sampleDetail, 'en');
    expect(summary.finalBatchNo).toBe('LOT-FG-8821');
    expect(summary.complianceLabelKey).toBe(
      'manufacturingProductionOrderDetail.traceComplianceCompliant',
    );
    expect(summary.levelCount).toBeGreaterThan(0);
  });

  it('builds graph nodes for raw and finished-good columns', () => {
    const graph = buildTraceabilityGraph(sampleRows, 'en', {
      productCode: 'FG-1004',
      productNameAr: 'مصل',
      productNameEn: 'Serum',
    });
    expect(graph.nodes.some((n) => n.column === 'raw')).toBe(true);
    expect(graph.nodes.some((n) => n.column === 'fg')).toBe(true);
    expect(graph.edges).toEqual([{ fromId: 'raw-batch-id', toId: 'fg-batch-id' }]);
  });

  it('filters movement rows by completed status', () => {
    const completed = buildTraceabilityMovementRows(sampleRows, 'en', 'completed');
    expect(completed).toHaveLength(1);
    const pending = buildTraceabilityMovementRows(sampleRows, 'en', 'pending');
    expect(pending).toHaveLength(0);
  });
});
