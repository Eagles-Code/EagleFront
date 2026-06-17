import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import {
  SequenceResetPolicy,
  type SequenceDetailDto,
  type SequenceEntityLookupItem,
  type SequenceListItemDto,
  type SequenceLookupItem,
  type SequenceResetPolicyValue,
} from '../models/sequence.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const RESET_POLICY_BY_NAME: Record<string, SequenceResetPolicyValue> = {
  None: SequenceResetPolicy.None,
  Yearly: SequenceResetPolicy.Yearly,
  Monthly: SequenceResetPolicy.Monthly,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = str(o, camel, pascal).trim();
  return v ? v : null;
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

function longNum(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  return num(o, camel, pascal, fallback);
}

function nullableInt(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function nullableGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = str(o, camel, pascal);
  if (!raw.trim()) {
    return null;
  }
  return normalizeGuidString(raw.trim()) || raw.trim();
}

function resetPolicy(o: Record<string, unknown>): SequenceResetPolicyValue {
  return parseApiEnum(
    pickField(o, 'resetPolicy', 'ResetPolicy'),
    RESET_POLICY_BY_NAME,
    SequenceResetPolicy.None,
  );
}

function branchFields(o: Record<string, unknown>): { branchPublicId: string | null; branchCode: string | null } {
  const nested = o['branch'] ?? o['Branch'];
  if (nested && typeof nested === 'object') {
    const b = nested as Record<string, unknown>;
    return {
      branchPublicId: nullableGuid(b, 'publicId', 'PublicId'),
      branchCode: strNull(b, 'code', 'Code'),
    };
  }
  return {
    branchPublicId: nullableGuid(o, 'branchPublicId', 'BranchPublicId'),
    branchCode: strNull(o, 'branchCode', 'BranchCode'),
  };
}

export function normalizeSequenceListItem(raw: unknown): SequenceListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branch = branchFields(o);
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    entityName: str(o, 'entityName', 'EntityName'),
    branchPublicId: branch.branchPublicId,
    branchCode: branch.branchCode,
    year: nullableInt(o, 'year', 'Year'),
    month: nullableInt(o, 'month', 'Month'),
    currentValue: longNum(o, 'currentValue', 'CurrentValue', 0),
    incrementBy: num(o, 'incrementBy', 'IncrementBy', 1),
    paddingLength: num(o, 'paddingLength', 'PaddingLength', 6),
    resetPolicy: resetPolicy(o),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeSequenceDetail(raw: unknown): SequenceDetailDto {
  return normalizeSequenceListItem(raw);
}

export function normalizeSequenceLookupItem(raw: unknown): SequenceLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    entityName: str(o, 'entityName', 'EntityName'),
    branchPublicId: nullableGuid(o, 'branchPublicId', 'BranchPublicId'),
  };
}

export function normalizeSequenceEntityLookupItem(raw: unknown): SequenceEntityLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    entityName: str(o, 'entityName', 'EntityName'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
  };
}

export function normalizePagedSequenceResult(raw: unknown): PagedResult<SequenceListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeSequenceListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeSequenceListItem(row)) : [];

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

export function normalizeSequenceLookupList(raw: unknown): SequenceLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeSequenceLookupItem(row));
}

export function normalizeSequenceEntityList(raw: unknown): SequenceEntityLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeSequenceEntityLookupItem(row));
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
