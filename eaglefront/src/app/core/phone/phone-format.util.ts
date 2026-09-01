/** Country-specific phone patterns (national number, optional leading 0). */
export interface PhoneCountryRule {
  /** ISO 3166-1 alpha-2 */
  countryCode: string;
  /** Regex for digits-only national number (without country code). */
  nationalPattern: RegExp;
  /** Example for placeholder/hint. */
  example: string;
  minDigits: number;
  maxDigits: number;
}

const PHONE_COUNTRY_RULES: PhoneCountryRule[] = [
  { countryCode: 'SA', nationalPattern: /^0?5\d{8}$/, example: '0501234567', minDigits: 9, maxDigits: 10 },
  { countryCode: 'EG', nationalPattern: /^0?1[0125]\d{8}$/, example: '01012345678', minDigits: 10, maxDigits: 11 },
  { countryCode: 'AE', nationalPattern: /^0?5[024568]\d{7}$/, example: '0501234567', minDigits: 9, maxDigits: 10 },
  { countryCode: 'KW', nationalPattern: /^[569]\d{7}$/, example: '50123456', minDigits: 8, maxDigits: 8 },
  { countryCode: 'QA', nationalPattern: /^[3567]\d{7}$/, example: '33123456', minDigits: 8, maxDigits: 8 },
  { countryCode: 'BH', nationalPattern: /^[369]\d{7}$/, example: '36123456', minDigits: 8, maxDigits: 8 },
  { countryCode: 'OM', nationalPattern: /^[79]\d{7}$/, example: '91234567', minDigits: 8, maxDigits: 8 },
  { countryCode: 'JO', nationalPattern: /^0?7[789]\d{7}$/, example: '0791234567', minDigits: 9, maxDigits: 10 },
  { countryCode: 'LB', nationalPattern: /^[37]\d{6,7}$/, example: '71234567', minDigits: 7, maxDigits: 8 },
  { countryCode: 'IQ', nationalPattern: /^0?7[3-9]\d{8}$/, example: '07701234567', minDigits: 10, maxDigits: 11 },
  { countryCode: 'US', nationalPattern: /^[2-9]\d{9}$/, example: '2025551234', minDigits: 10, maxDigits: 10 },
  { countryCode: 'GB', nationalPattern: /^0?7\d{9}$/, example: '07123456789', minDigits: 10, maxDigits: 11 },
];

const INTERNATIONAL_FALLBACK = /^\+?[0-9\s\-().]{7,20}$/;

export function phoneCountryRule(countryCode: string | null | undefined): PhoneCountryRule | null {
  const code = (countryCode ?? '').trim().toUpperCase();
  if (!code) {
    return null;
  }
  return PHONE_COUNTRY_RULES.find((r) => r.countryCode === code) ?? null;
}

/** Strip formatting chars; keep leading + for international numbers. */
export function normalizePhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('+')) {
    return '+' + trimmed.slice(1).replace(/\D/g, '');
  }
  return trimmed.replace(/\D/g, '');
}

export function isValidPhoneForCountry(raw: string, countryCode: string | null | undefined): boolean {
  const value = raw.trim();
  if (!value) {
    return true;
  }

  const normalized = normalizePhoneInput(value);
  if (!normalized) {
    return false;
  }

  const rule = phoneCountryRule(countryCode);
  if (!rule) {
    return INTERNATIONAL_FALLBACK.test(value);
  }

  const digits = normalized.startsWith('+') ? normalized.slice(1) : normalized;
  return rule.nationalPattern.test(digits);
}

export function phoneExampleForCountry(countryCode: string | null | undefined): string {
  return phoneCountryRule(countryCode)?.example ?? '+966501234567';
}
