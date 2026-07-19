import type {
  BomRoutingNoteDto,
  BomRoutingPrintDataDto,
  BomRoutingSummaryDto,
} from './bom-routing.model';
import {
  BomRoutingNoteAccentKind,
  RoutingOperationStatus,
  type BomRoutingNoteAccentKindValue,
  type RoutingOperationStatusValue,
} from './bom.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type { BomRoutingOperationDetailDto } from './bom.model';
import { normalizeBomOperation } from './bom-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string, fallback = ''): string {
  const raw = o[camel] ?? o[pascal];
  return typeof raw === 'string' ? raw : fallback;
}

function optionalStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = o[camel] ?? o[pascal];
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  return typeof raw === 'string' ? raw : null;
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

function enumInt<T extends number>(o: Record<string, unknown>, camel: string, pascal: string, fallback: T): T {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  if (typeof v === 'number') {
    return v as T;
  }
  const n = Number(v);
  return Number.isFinite(n) ? (n as T) : fallback;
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

function normalizeRoutingNote(raw: unknown): BomRoutingNoteDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    sortOrder: int(o, 'sortOrder', 'SortOrder', 0),
    textAr: str(o, 'textAr', 'TextAr'),
    textEn: str(o, 'textEn', 'TextEn'),
    accentKind: enumInt<BomRoutingNoteAccentKindValue>(o, 'accentKind', 'AccentKind', BomRoutingNoteAccentKind.Primary),
  };
}

export function normalizeBomRoutingSummary(raw: unknown): BomRoutingSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawOps = o['operations'] ?? o['Operations'];
  const rawNotes = o['notes'] ?? o['Notes'];
  const operations = Array.isArray(rawOps)
    ? rawOps.map((row) => normalizeBomOperation(row))
    : [];
  const notes = Array.isArray(rawNotes) ? rawNotes.map((row) => normalizeRoutingNote(row)) : [];

  return {
    bomPublicId: guid(o, 'bomPublicId', 'BomPublicId'),
    bomCode: str(o, 'bomCode', 'BomCode'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    version: int(o, 'version', 'Version', 1),
    status: enumInt(o, 'status', 'Status', 1),
    totalSetupTimeMinutes: int(o, 'totalSetupTimeMinutes', 'TotalSetupTimeMinutes', 0),
    averageCycleTimeMinutesPerUnit: num(o, 'averageCycleTimeMinutesPerUnit', 'AverageCycleTimeMinutesPerUnit', 0),
    workCenterCount: int(o, 'workCenterCount', 'WorkCenterCount', 0),
    routingEfficiencyPercent: num(o, 'routingEfficiencyPercent', 'RoutingEfficiencyPercent', 0),
    operations,
    notes,
    technicalDiagramAttachmentPublicId: optionalGuid(
      o,
      'technicalDiagramAttachmentPublicId',
      'TechnicalDiagramAttachmentPublicId',
    ),
  };
}

export function normalizeBomRoutingPrintData(raw: unknown): BomRoutingPrintDataDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const summaryRaw = o['summary'] ?? o['Summary'] ?? o;
  return {
    summary: normalizeBomRoutingSummary(summaryRaw),
    generatedAtUtc: str(o, 'generatedAtUtc', 'GeneratedAtUtc'),
  };
}

export function computeRoutingKpisFromOperations(operations: BomRoutingOperationDetailDto[]): {
  totalSetupTimeMinutes: number;
  averageCycleTimeMinutesPerUnit: number;
  workCenterCount: number;
  routingEfficiencyPercent: number;
} {
  const totalSetupTimeMinutes = operations.reduce((sum, op) => sum + op.setupTimeMinutes, 0);
  const averageCycleTimeMinutesPerUnit =
    operations.length === 0
      ? 0
      : Math.round((operations.reduce((sum, op) => sum + op.runTimeMinutesPerUnit, 0) / operations.length) * 100) /
        100;
  const workCenterCount = new Set(operations.map((op) => op.workCenterPublicId)).size;
  const activeCount = operations.filter((op) => op.status === RoutingOperationStatus.Active).length;
  const routingEfficiencyPercent =
    operations.length === 0 ? 0 : Math.round((activeCount * 1000) / operations.length) / 10;

  return {
    totalSetupTimeMinutes,
    averageCycleTimeMinutesPerUnit,
    workCenterCount,
    routingEfficiencyPercent,
  };
}

export type { RoutingOperationStatusValue };
