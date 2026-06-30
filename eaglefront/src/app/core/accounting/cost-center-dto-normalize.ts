import type {
  CostCenterActivityLineDto,
  CostCenterActivityReportDto,
  CostCenterDetailDto,
  CostCenterListItemDto,
  CostCenterLookupDto,
} from '../models/cost-center.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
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

export function normalizeCostCenterListItem(raw: unknown): CostCenterListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    parentCostCenterPublicId: strNull(o, 'parentCostCenterPublicId', 'ParentCostCenterPublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    annualBudget: numNull(o, 'annualBudget', 'AnnualBudget'),
  };
}

export function normalizeCostCenterDetail(raw: unknown): CostCenterDetailDto {
  return normalizeCostCenterListItem(raw);
}

export function normalizeCostCenterLookup(raw: unknown): CostCenterLookupDto {
  const item = normalizeCostCenterListItem(raw);
  return {
    publicId: item.publicId,
    code: item.code,
    nameAr: item.nameAr,
    nameEn: item.nameEn,
    annualBudget: item.annualBudget,
  };
}

export function normalizePagedCostCenterItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizeCostCenterListItem(row)),
  };
}

export function normalizeCostCenterActivityLine(raw: unknown): CostCenterActivityLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    costCenterPublicId:
      normalizeGuidString(str(o, 'costCenterPublicId', 'CostCenterPublicId')) ||
      str(o, 'costCenterPublicId', 'CostCenterPublicId'),
    parentCostCenterPublicId: strNull(o, 'parentCostCenterPublicId', 'ParentCostCenterPublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    depth: num(o, 'depth', 'Depth', 0),
    isGroup: bool(o, 'isGroup', 'IsGroup', false),
    totalDebit: num(o, 'totalDebit', 'TotalDebit'),
    totalCredit: num(o, 'totalCredit', 'TotalCredit'),
    netDebitMinusCredit: num(o, 'netDebitMinusCredit', 'NetDebitMinusCredit'),
  };
}

export function normalizeCostCenterActivityReport(raw: unknown): CostCenterActivityReportDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map((row) => normalizeCostCenterActivityLine(row)) : [];
  return {
    fromDate: str(o, 'fromDate', 'FromDate'),
    toDate: str(o, 'toDate', 'ToDate'),
    lines,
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
