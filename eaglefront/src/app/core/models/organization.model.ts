/** `OrganizationDetailDto` — docs/02 Core Setup § Organizations. */
export interface OrganizationDetailDto {
  publicId: string;
  code: string;
  logoUrl: string | null;
  commercialRegistration: string | null;
  taxNumber: string | null;
  isActive: boolean;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  email: string;
  website: string | null;
  phoneNumber: string | null;
  mobileNumber: string;
  whatsAppNumber: string;
  address: string;
  city: string;
  defaultCurrencyPublicId: string | null;
  /** Often returned with organization detail for display even when not in currency lookup. */
  defaultCurrencyCode: string | null;
}
