import type { CodeLookupItem } from '../models/code-lookup.model';
import type { OrganizationDetailDto } from '../models/organization.model';

/** Normalize GUID strings so `<select>` values match lookup rows (API casing may differ). */
export function normalizeGuidString(s: string | null | undefined): string {
  const t = s?.trim();
  if (!t) {
    return '';
  }
  return t.toLowerCase();
}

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

function bool(o: Record<string, unknown>, camel: string, pascal: string): boolean {
  const v = o[camel] ?? o[pascal];
  if (typeof v === 'boolean') {
    return v;
  }
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}

/** Eagle APIs may emit camelCase or PascalCase JSON depending on serializer settings. */
export function normalizeOrganizationDetail(raw: unknown): OrganizationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code:
      str(o, 'code', 'Code') ||
      str(o, 'organizationCode', 'OrganizationCode') ||
      str(o, 'orgCode', 'OrgCode'),
    logoUrl: strNull(o, 'logoUrl', 'LogoUrl'),
    commercialRegistration: strNull(o, 'commercialRegistration', 'CommercialRegistration'),
    taxNumber: strNull(o, 'taxNumber', 'TaxNumber'),
    isActive: bool(o, 'isActive', 'IsActive'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    descriptionAr: strNull(o, 'descriptionAr', 'DescriptionAr'),
    descriptionEn: strNull(o, 'descriptionEn', 'DescriptionEn'),
    email: str(o, 'email', 'Email'),
    website: strNull(o, 'website', 'Website'),
    phoneNumber: strNull(o, 'phoneNumber', 'PhoneNumber'),
    mobileNumber: str(o, 'mobileNumber', 'MobileNumber'),
    whatsAppNumber: str(o, 'whatsAppNumber', 'WhatsAppNumber'),
    address: str(o, 'address', 'Address'),
    city: str(o, 'city', 'City'),
    defaultCurrencyPublicId: (() => {
      const raw =
        strNull(o, 'defaultCurrencyPublicId', 'DefaultCurrencyPublicId') ??
        strNull(o, 'currencyPublicId', 'CurrencyPublicId') ??
        strNull(o, 'defaultCurrencyId', 'DefaultCurrencyId');
      const n = normalizeGuidString(raw);
      return n || null;
    })(),
    defaultCurrencyCode:
      strNull(o, 'defaultCurrencyCode', 'DefaultCurrencyCode') ??
      strNull(o, 'currencyCode', 'CurrencyCode'),
  };
}

export function normalizeCodeLookupItem(raw: unknown): CodeLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pid = normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId');
  return {
    publicId: pid,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
  };
}

/**
 * Ensures the organization's default currency appears in the dropdown: fixes GUID casing mismatch
 * and injects a row when the API omits it from `GET currencies/lookup`.
 */
export function mergeOrganizationCurrencyLookup(
  lookup: CodeLookupItem[],
  detail: OrganizationDetailDto,
): CodeLookupItem[] {
  const id = normalizeGuidString(detail.defaultCurrencyPublicId);
  if (!id) {
    return lookup;
  }
  if (lookup.some((c) => normalizeGuidString(c.publicId) === id)) {
    return lookup;
  }
  const code = (detail.defaultCurrencyCode ?? '').trim() || '—';
  return [{ publicId: id, code, nameAr: code, nameEn: code }, ...lookup];
}
