import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  AssetCategoryDetailDto,
  AssetCategoryListItemDto,
  AssetCategoryLookupDto,
} from './asset-category.model';
import { DepreciationMethod, type DepreciationMethodValue } from './asset-category.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return '';
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return defaultValue;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return defaultValue;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.toLowerCase() === 'true';
  return Boolean(v);
}

function parseDepreciationMethod(raw: unknown): DepreciationMethodValue | string {
  if (typeof raw === 'number' && (raw === 1 || raw === 2)) return raw as DepreciationMethodValue;
  const s = String(raw ?? '').trim();
  if (s === 'StraightLine' || s === '1') return DepreciationMethod.StraightLine;
  if (s === 'DecliningBalance' || s === '2') return DepreciationMethod.DecliningBalance;
  return s;
}

export function normalizeAssetCategoryListItem(raw: unknown): AssetCategoryListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    depreciationMethod: parseDepreciationMethod(o['depreciationMethod'] ?? o['DepreciationMethod']),
    defaultUsefulLifeMonths: num(o, 'defaultUsefulLifeMonths', 'DefaultUsefulLifeMonths'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    assetCount: num(o, 'assetCount', 'AssetCount'),
    assetAccountCode: str(o, 'assetAccountCode', 'AssetAccountCode'),
    accumulatedDepreciationAccountCode: str(o, 'accumulatedDepreciationAccountCode', 'AccumulatedDepreciationAccountCode'),
    depreciationExpenseAccountCode: str(o, 'depreciationExpenseAccountCode', 'DepreciationExpenseAccountCode'),
  };
}

export function normalizeAssetCategoryDetail(raw: unknown): AssetCategoryDetailDto {
  const item = normalizeAssetCategoryListItem(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...item,
    assetAccountPublicId:
      normalizeGuidString(str(o, 'assetAccountPublicId', 'AssetAccountPublicId')) ||
      str(o, 'assetAccountPublicId', 'AssetAccountPublicId'),
    accumulatedDepreciationAccountPublicId:
      normalizeGuidString(str(o, 'accumulatedDepreciationAccountPublicId', 'AccumulatedDepreciationAccountPublicId')) ||
      str(o, 'accumulatedDepreciationAccountPublicId', 'AccumulatedDepreciationAccountPublicId'),
    depreciationExpenseAccountPublicId:
      normalizeGuidString(str(o, 'depreciationExpenseAccountPublicId', 'DepreciationExpenseAccountPublicId')) ||
      str(o, 'depreciationExpenseAccountPublicId', 'DepreciationExpenseAccountPublicId'),
  };
}

export function normalizeAssetCategoryLookup(raw: unknown): AssetCategoryLookupDto {
  const item = normalizeAssetCategoryListItem(raw);
  return {
    publicId: item.publicId,
    code: item.code,
    nameAr: item.nameAr,
    nameEn: item.nameEn,
  };
}

export function normalizePagedAssetCategoryItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) return data;
  return { ...data, items: items.map((row) => normalizeAssetCategoryListItem(row)) };
}

export function extractCreatedPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) return normalizeGuidString(pid) || pid;
  }
  return '';
}
