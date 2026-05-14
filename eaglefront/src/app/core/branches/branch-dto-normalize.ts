import type { BranchDetailDto, BranchListItemDto } from '../models/branch.model';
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

function addressLineFrom(o: Record<string, unknown>): string | null {
  const line =
    strNull(o, 'addressLine', 'AddressLine') ??
    strNull(o, 'address', 'Address') ??
    strNull(o, 'street', 'Street');
  const city = strNull(o, 'city', 'City');
  if (line && city) {
    return `${line}، ${city}`;
  }
  return line ?? city;
}

export function normalizeBranchListItem(raw: unknown): BranchListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const orgPid =
    normalizeGuidString(strNull(o, 'organizationPublicId', 'OrganizationPublicId')) ||
    normalizeGuidString(str(o, 'organizationPublicId', 'OrganizationPublicId'));
  const countryPid = strNull(o, 'countryPublicId', 'CountryPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    organizationPublicId: orgPid || '',
    countryPublicId: countryPid ? normalizeGuidString(countryPid) || countryPid : null,
    isActive: bool(o, 'isActive', 'IsActive', true),
    isMain: bool(o, 'isMain', 'IsMain', false),
    addressLine: addressLineFrom(o),
  };
}

export function normalizeBranchDetail(raw: unknown): BranchDetailDto {
  return normalizeBranchListItem(raw);
}

export function normalizePagedBranchItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizeBranchListItem(row)),
  };
}

/** `POST /api/branches` may return `data` as Guid string or wrapped object. */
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
