import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ManufacturingCostingMethod,
  WorkOrderSchedulingMode,
  type ManufacturingCostingMethodValue,
  type ManufacturingSettingsDto,
  type WorkOrderSchedulingModeValue,
} from './manufacturing-settings.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function optionalGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = str(o, camel, pascal);
  const id = normalizeGuidString(raw);
  return id || null;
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

function enumValue<T extends number>(raw: number, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}

export function normalizeManufacturingSettingsDetail(raw: unknown): ManufacturingSettingsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicIdRaw = str(o, 'publicId', 'PublicId');
  const publicId = normalizeGuidString(publicIdRaw) || null;
  const costingRaw = num(o, 'costingMethod', 'CostingMethod', ManufacturingCostingMethod.Actual);
  const schedulingRaw = num(
    o,
    'workOrderSchedulingMode',
    'WorkOrderSchedulingMode',
    WorkOrderSchedulingMode.Automatic,
  );

  return {
    publicId,
    defaultWipAccountPublicId: optionalGuid(o, 'defaultWipAccountPublicId', 'DefaultWipAccountPublicId'),
    defaultProductionVarianceAccountPublicId: optionalGuid(
      o,
      'defaultProductionVarianceAccountPublicId',
      'DefaultProductionVarianceAccountPublicId',
    ),
    defaultOverheadAbsorptionAccountPublicId: optionalGuid(
      o,
      'defaultOverheadAbsorptionAccountPublicId',
      'DefaultOverheadAbsorptionAccountPublicId',
    ),
    defaultLaborClearingAccountPublicId: optionalGuid(
      o,
      'defaultLaborClearingAccountPublicId',
      'DefaultLaborClearingAccountPublicId',
    ),
    costingMethod: enumValue<ManufacturingCostingMethodValue>(
      costingRaw,
      [ManufacturingCostingMethod.Actual, ManufacturingCostingMethod.Standard],
      ManufacturingCostingMethod.Actual,
    ),
    isBomManagementEnabled: bool(o, 'isBomManagementEnabled', 'IsBomManagementEnabled', true),
    isWorkCentersEnabled: bool(o, 'isWorkCentersEnabled', 'IsWorkCentersEnabled', true),
    workOrderSchedulingMode: enumValue<WorkOrderSchedulingModeValue>(
      schedulingRaw,
      [WorkOrderSchedulingMode.Automatic, WorkOrderSchedulingMode.ManualOnly],
      WorkOrderSchedulingMode.Automatic,
    ),
  };
}

export function extractUpsertedSettingsPublicId(raw: unknown): string {
  if (typeof raw === 'string') {
    return normalizeGuidString(raw) || raw;
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const id = str(o, 'publicId', 'PublicId') || str(o, 'data', 'Data');
    return normalizeGuidString(id) || id;
  }
  return '';
}
