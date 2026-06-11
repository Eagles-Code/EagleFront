import { normalizeGuidString } from './organization-dto-normalize';
import type { OrganizationDetailDto } from '../models/organization.model';

/** Builds multipart body for `PUT /api/organizations/{id}` from current detail + overrides. */
export function buildOrganizationFormData(
  detail: OrganizationDetailDto,
  overrides: { defaultCurrencyPublicId?: string; isActive?: boolean },
): FormData {
  const fd = new FormData();
  const append = (key: string, value: string) => fd.append(key, value);

  append('Code', (detail.code ?? '').trim());
  append('NameAr', (detail.nameAr ?? '').trim());
  append('NameEn', (detail.nameEn ?? '').trim());
  append('DescriptionAr', (detail.descriptionAr ?? '').trim());
  append('DescriptionEn', (detail.descriptionEn ?? '').trim());
  append('Email', (detail.email ?? '').trim());
  append('Website', (detail.website ?? '').trim());
  append('PhoneNumber', (detail.phoneNumber ?? '').trim());
  append('MobileNumber', (detail.mobileNumber ?? '').trim());
  append('WhatsAppNumber', (detail.whatsAppNumber ?? '').trim());
  append('Address', (detail.address ?? '').trim());
  append('City', (detail.city ?? '').trim());
  append('CommercialRegistration', (detail.commercialRegistration ?? '').trim());
  append('TaxNumber', (detail.taxNumber ?? '').trim());

  const cur =
    overrides.defaultCurrencyPublicId !== undefined
      ? overrides.defaultCurrencyPublicId.trim()
      : (detail.defaultCurrencyPublicId ?? '').trim();
  if (cur) {
    append('DefaultCurrencyPublicId', normalizeGuidString(cur));
  }

  const active = overrides.isActive !== undefined ? overrides.isActive : detail.isActive;
  append('IsActive', active ? 'true' : 'false');

  return fd;
}
