import type { PagedResult } from '../models/api-response.model';
import type {
  PayrollGenerateItemsResultDto,
  PayrollItemListItemDto,
  PayrollRunDetailDto,
  PayrollRunListItemDto,
  PayrollRunStatus,
  PayrollItemType,
} from '../models/payroll-run.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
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
  if (v === null || v === undefined || v === '') {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function dateOnly(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function dateTimeOrNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

function guidOrNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = str(o, camel, pascal);
  return normalizeGuidString(raw) || raw || null;
}

export function normalizePayrollRunListItem(raw: unknown): PayrollRunListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    runCode: str(o, 'runCode', 'RunCode'),
    periodStart: dateOnly(o, 'periodStart', 'PeriodStart'),
    periodEnd: dateOnly(o, 'periodEnd', 'PeriodEnd'),
    status: num(o, 'status', 'Status', 1) as PayrollRunStatus,
    processedAt: dateTimeOrNull(o, 'processedAt', 'ProcessedAt'),
  };
}

export function normalizePayrollRunDetail(raw: unknown): PayrollRunDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizePayrollRunListItem(raw);
  return {
    ...base,
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId'),
    processedByUserPublicId: guidOrNull(o, 'processedByUserPublicId', 'ProcessedByUserPublicId'),
    notes: (() => {
      const n = o['notes'] ?? o['Notes'];
      return n === null || n === undefined ? null : String(n);
    })(),
  };
}

export function normalizePayrollItemListItem(raw: unknown): PayrollItemListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const notesRaw = o['notes'] ?? o['Notes'];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeePublicId:
      normalizeGuidString(str(o, 'employeePublicId', 'EmployeePublicId')) || str(o, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(o, 'employeeCode', 'EmployeeCode'),
    itemType: num(o, 'itemType', 'ItemType', 1) as PayrollItemType,
    amount: num(o, 'amount', 'Amount', 0),
    isEarning: bool(o, 'isEarning', 'IsEarning', true),
    notes: notesRaw === null || notesRaw === undefined ? null : String(notesRaw),
    costCenterPublicId: guidOrNull(o, 'costCenterPublicId', 'CostCenterPublicId'),
  };
}

function normalizePaged<T>(
  raw: unknown,
  mapRow: (row: unknown) => T,
): PagedResult<T> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => mapRow(row));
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
  const itemsRaw = Array.isArray(rawItems) ? rawItems : [];
  const items = itemsRaw.map((row) => mapRow(row));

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

export function normalizePagedPayrollRunResult(raw: unknown): PagedResult<PayrollRunListItemDto> {
  return normalizePaged(raw, normalizePayrollRunListItem);
}

export function normalizePagedPayrollItemResult(raw: unknown): PagedResult<PayrollItemListItemDto> {
  return normalizePaged(raw, normalizePayrollItemListItem);
}

export function extractCreatedPayrollRunPublicId(raw: unknown): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'string') {
    return normalizeGuidString(raw) || raw;
  }
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const id = o['publicId'] ?? o['PublicId'] ?? o['value'] ?? o['Value'];
    if (id !== null && id !== undefined) {
      const s = String(id);
      return normalizeGuidString(s) || s;
    }
  }
  return null;
}

export function normalizePayrollGenerateItemsResult(raw: unknown): PayrollGenerateItemsResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    itemsAdded: num(o, 'itemsAdded', 'ItemsAdded', 0),
    employeesSkipped: num(o, 'employeesSkipped', 'EmployeesSkipped', 0),
  };
}
