export interface LoginRequest {
  userNameOrEmail: string;
  password: string;
  branchPublicId?: string | null;
  branchCode?: string | null;
}

/** In-app password change (see `POST identity/password/reset`). User is identified from the JWT only. */
export interface PasswordResetRequest {
  currentPassword: string;
  newPassword: string;
}

export interface LoginResponseData {
  accessToken: string;
  expiresInMinutes: number;
  userPublicId: string;
  userName: string;
  email: string;
  organizationId: number;
  branchId: number;
  branchPublicId?: string | null;
}

export interface SystemUiPreferences {
  defaultCountryCode: string;
  defaultCurrencyCode: string;
  defaultLanguageCode: string;
  timeZoneId: string;
  dateFormat: string;
  numberDecimalPlaces: number;
  /** API may send a day name or a numeric `DayOfWeek`-style value (0 = Sunday … 6 = Saturday). */
  weekStartsOn: string | number;
  /** 'default' | 'luminous' — optional until backend ships */
  uiStyleVariant?: string | null;
}

export interface RoleSummary {
  rolePublicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface CurrentUser {
  publicId: string;
  userName: string;
  email: string;
  fullNameEn: string;
  fullNameAr: string;
  phone: string;
  preferredLanguageId: number;
  isLocked: boolean;
  organizationId: number;
  branchId: number;
  roles: RoleSummary[];
  permissions: string[];
  systemUiPreferences: SystemUiPreferences;
}
