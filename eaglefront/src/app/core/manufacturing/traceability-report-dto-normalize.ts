import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type { TraceabilityReportRowDto } from './traceability-report.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function optionalStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = str(o, camel, pascal);
  return v || null;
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

export function normalizeTraceabilityReportRow(raw: unknown): TraceabilityReportRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    productionOrderPublicId: guid(o, 'productionOrderPublicId', 'ProductionOrderPublicId'),
    productionOrderDocumentNo: str(o, 'productionOrderDocumentNo', 'ProductionOrderDocumentNo'),
    parentBatchPublicId: optionalGuid(o, 'parentBatchPublicId', 'ParentBatchPublicId'),
    parentBatchNo: optionalStr(o, 'parentBatchNo', 'ParentBatchNo'),
    componentBatchPublicId: guid(o, 'componentBatchPublicId', 'ComponentBatchPublicId'),
    componentBatchNo: str(o, 'componentBatchNo', 'ComponentBatchNo'),
    qty: num(o, 'qty', 'Qty'),
  };
}

export function normalizeTraceabilityReportRows(raw: unknown): TraceabilityReportRowDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => normalizeTraceabilityReportRow(item));
}
