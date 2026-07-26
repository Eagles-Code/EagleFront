import type { PagedResult } from '../models/api-response.model';
import type {
  DocumentAccountingMappingDetailDto,
  DocumentAccountingMappingDocumentTypeDto,
  DocumentAccountingMappingListItemDto,
} from '../models/document-accounting-mapping.model';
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

function accountFields(o: Record<string, unknown>): Pick<
  DocumentAccountingMappingDetailDto,
  | 'revenueAccountPublicId'
  | 'expenseAccountPublicId'
  | 'inventoryAccountPublicId'
  | 'taxAccountPublicId'
  | 'discountAccountPublicId'
  | 'receivableAccountPublicId'
  | 'payableAccountPublicId'
  | 'cogsAccountPublicId'
  | 'assetAccountPublicId'
  | 'accumulatedDepreciationAccountPublicId'
  | 'depreciationExpenseAccountPublicId'
> {
  return {
    revenueAccountPublicId: strNull(o, 'revenueAccountPublicId', 'RevenueAccountPublicId'),
    expenseAccountPublicId: strNull(o, 'expenseAccountPublicId', 'ExpenseAccountPublicId'),
    inventoryAccountPublicId: strNull(o, 'inventoryAccountPublicId', 'InventoryAccountPublicId'),
    taxAccountPublicId: strNull(o, 'taxAccountPublicId', 'TaxAccountPublicId'),
    discountAccountPublicId: strNull(o, 'discountAccountPublicId', 'DiscountAccountPublicId'),
    receivableAccountPublicId: strNull(o, 'receivableAccountPublicId', 'ReceivableAccountPublicId'),
    payableAccountPublicId: strNull(o, 'payableAccountPublicId', 'PayableAccountPublicId'),
    cogsAccountPublicId: strNull(o, 'cogsAccountPublicId', 'COGSAccountPublicId'),
    assetAccountPublicId: strNull(o, 'assetAccountPublicId', 'AssetAccountPublicId'),
    accumulatedDepreciationAccountPublicId: strNull(
      o,
      'accumulatedDepreciationAccountPublicId',
      'AccumulatedDepreciationAccountPublicId',
    ),
    depreciationExpenseAccountPublicId: strNull(
      o,
      'depreciationExpenseAccountPublicId',
      'DepreciationExpenseAccountPublicId',
    ),
  };
}

export function normalizeDocumentAccountingMappingListItem(
  raw: unknown,
): DocumentAccountingMappingListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentType: str(o, 'documentType', 'DocumentType'),
    branchPublicId: strNull(o, 'branchPublicId', 'BranchPublicId'),
    priority: num(o, 'priority', 'Priority', 2),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeDocumentAccountingMappingDetail(raw: unknown): DocumentAccountingMappingDetailDto {
  return {
    ...normalizeDocumentAccountingMappingListItem(raw),
    ...accountFields((raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>),
  };
}

export function normalizeDocumentAccountingMappingDocumentType(
  raw: unknown,
): DocumentAccountingMappingDocumentTypeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    code: str(o, 'code', 'Code'),
    labelEn: str(o, 'labelEn', 'LabelEn'),
    labelAr: str(o, 'labelAr', 'LabelAr'),
  };
}

export function normalizePagedDocumentAccountingMappingResult(
  raw: unknown,
): PagedResult<DocumentAccountingMappingListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeDocumentAccountingMappingListItem(row));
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
    ? rawItems.map((row) => normalizeDocumentAccountingMappingListItem(row))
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

export function extractCreatedDocumentAccountingMappingPublicId(raw: unknown): string {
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
