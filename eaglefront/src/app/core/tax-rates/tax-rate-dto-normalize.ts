import type { TaxRateDetailDto, TaxRateListItemDto, TaxRateLookupDto } from '../models/tax-rate.model';
import { TaxApplicationType } from '../models/tax-rate.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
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

function applicationType(o: Record<string, unknown>): TaxRateListItemDto['applicationType'] {
  const v = num(o, 'applicationType', 'ApplicationType', TaxApplicationType.Exclusive);
  return v === TaxApplicationType.Inclusive ? TaxApplicationType.Inclusive : TaxApplicationType.Exclusive;
}

export function normalizeTaxRateListItem(raw: unknown): TaxRateListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    rate: num(o, 'rate', 'Rate'),
    applicationType: applicationType(o),
    isDefault: bool(o, 'isDefault', 'IsDefault', false),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeTaxRateDetail(raw: unknown): TaxRateDetailDto {
  return normalizeTaxRateListItem(raw);
}

export function normalizeTaxRateLookup(raw: unknown): TaxRateLookupDto {
  const item = normalizeTaxRateListItem(raw);
  return {
    publicId: item.publicId,
    code: item.code,
    nameAr: item.nameAr,
    nameEn: item.nameEn,
    rate: item.rate,
    applicationType: item.applicationType,
  };
}

export function normalizePagedTaxRateItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizeTaxRateListItem(row)),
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
