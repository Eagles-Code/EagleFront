import type { PagedResult } from '../models/api-response.model';
import type {
  ContractType,
  EmployeeContractDetailDto,
  EmployeeContractListItemDto,
} from '../models/employee-contract.model';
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

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function dateStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v).slice(0, 10);
}

export function normalizeEmployeeContractListItem(raw: unknown): EmployeeContractListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeePublicId:
      normalizeGuidString(str(o, 'employeePublicId', 'EmployeePublicId')) ||
      str(o, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(o, 'employeeCode', 'EmployeeCode'),
    contractNumber: str(o, 'contractNumber', 'ContractNumber'),
    contractType: num(o, 'contractType', 'ContractType', 1) as ContractType,
    startDate: dateStr(o, 'startDate', 'StartDate') ?? '',
    endDate: dateStr(o, 'endDate', 'EndDate'),
    salaryStructurePublicId: strNull(o, 'salaryStructurePublicId', 'SalaryStructurePublicId'),
    salaryStructureName: strNull(o, 'salaryStructureName', 'SalaryStructureName'),
    basicSalary: num(o, 'basicSalary', 'BasicSalary', 0),
    housingAllowance: numNull(o, 'housingAllowance', 'HousingAllowance'),
    transportationAllowance: numNull(o, 'transportationAllowance', 'TransportationAllowance'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeEmployeeContractDetail(raw: unknown): EmployeeContractDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...normalizeEmployeeContractListItem(raw),
    housingAllowance: numNull(o, 'housingAllowance', 'HousingAllowance'),
    transportationAllowance: numNull(o, 'transportationAllowance', 'TransportationAllowance'),
  };
}

export function normalizePagedEmployeeContractResult(raw: unknown): PagedResult<EmployeeContractListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeEmployeeContractListItem(row));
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
    ? rawItems.map((row) => normalizeEmployeeContractListItem(row))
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

export function extractCreatedEmployeeContractPublicId(raw: unknown): string {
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
