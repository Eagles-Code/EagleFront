import type { PagedResult } from '../models/api-response.model';
import type {
  CategoryDetailDto,
  CategoryListItemDto,
  CategoryLookupItem,
  CategoryTreeNodeDto,
} from '../models/category.model';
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
  return String(v);
}

function guidNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = strNull(o, camel, pascal);
  return v ? normalizeGuidString(v) || v : null;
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

function strArray(o: Record<string, unknown>, camel: string, pascal: string): string[] {
  const v = o[camel] ?? o[pascal];
  if (!Array.isArray(v)) {
    return [];
  }
  return v
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .map((item) => normalizeGuidString(item) || item);
}

export function normalizeCategoryListItem(raw: unknown): CategoryListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    logoUrl: strNull(o, 'logoUrl', 'LogoUrl'),
    displayOrder: num(o, 'displayOrder', 'DisplayOrder', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
    parentCategoryPublicId: guidNull(o, 'parentCategoryPublicId', 'ParentCategoryPublicId'),
    parentCategoryNameAr: strNull(o, 'parentCategoryNameAr', 'ParentCategoryNameAr'),
    parentCategoryNameEn: strNull(o, 'parentCategoryNameEn', 'ParentCategoryNameEn'),
  };
}

export function normalizeCategoryTreeNode(raw: unknown): CategoryTreeNodeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeCategoryListItem(raw);
  const rawChildren = o['children'] ?? o['Children'];
  return {
    ...base,
    children: Array.isArray(rawChildren) ? rawChildren.map((row) => normalizeCategoryTreeNode(row)) : [],
  };
}

export function normalizeCategoryDetail(raw: unknown): CategoryDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...normalizeCategoryListItem(raw),
    breadcrumbPathFromRoot: strArray(o, 'breadcrumbPathFromRoot', 'BreadcrumbPathFromRoot'),
  };
}

export function normalizeCategoryLookupItem(raw: unknown): CategoryLookupItem {
  const item = normalizeCategoryListItem(raw);
  return {
    publicId: item.publicId,
    code: item.code,
    nameAr: item.nameAr,
    nameEn: item.nameEn,
    logoUrl: item.logoUrl,
    displayOrder: item.displayOrder,
    isActive: item.isActive,
    parentCategoryPublicId: item.parentCategoryPublicId,
  };
}

/** Normalizes API `PagedResult` (camelCase or PascalCase) or a bare array. */
export function normalizePagedCategoryResult(raw: unknown): PagedResult<CategoryListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeCategoryListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeCategoryListItem(row)) : [];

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

export function normalizeCategoryTree(raw: unknown): CategoryTreeNodeDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeCategoryTreeNode(row));
}

export function normalizeCategoryLookupList(raw: unknown): CategoryLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeCategoryLookupItem(row));
}

/** `POST /api/categories` may return `data` as Guid string or wrapped object. */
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
