import type { PagedResult } from '../models/api-response.model';
import type { EmployeePayrollItemDto, PayrollItemType, PayrollRunStatus } from '../models/employee-payroll-item.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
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

function dateStr(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v ? String(v).slice(0, 10) : '';
}

export function normalizeEmployeePayrollItem(raw: unknown): EmployeePayrollItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    payrollRunPublicId:
      normalizeGuidString(str(o, 'payrollRunPublicId', 'PayrollRunPublicId')) ||
      str(o, 'payrollRunPublicId', 'PayrollRunPublicId'),
    runCode: str(o, 'runCode', 'RunCode'),
    periodStart: dateStr(o, 'periodStart', 'PeriodStart'),
    periodEnd: dateStr(o, 'periodEnd', 'PeriodEnd'),
    runStatus: num(o, 'runStatus', 'RunStatus', 1) as PayrollRunStatus,
    itemType: num(o, 'itemType', 'ItemType', 1) as PayrollItemType,
    amount: num(o, 'amount', 'Amount', 0),
    isEarning: bool(o, 'isEarning', 'IsEarning', true),
    notes: strNull(o, 'notes', 'Notes'),
  };
}

export function normalizePagedEmployeePayrollItemResult(raw: unknown): PagedResult<EmployeePayrollItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeEmployeePayrollItem(row));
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
    ? rawItems.map((row) => normalizeEmployeePayrollItem(row))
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
