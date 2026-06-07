import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type { WarehouseResponsibilityDto } from './warehouse-responsibilities.service';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v).trim();
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = str(o, camel, pascal);
  return v || null;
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
  return String(v).toLowerCase() === 'true';
}

export function normalizeWarehouseResponsibility(raw: unknown): WarehouseResponsibilityDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fullNameAr = strNull(o, 'fullNameAr', 'FullNameAr');
  const fullNameEn = strNull(o, 'fullNameEn', 'FullNameEn');
  const legacyFullName = strNull(o, 'fullName', 'FullName');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    userPublicId:
      normalizeGuidString(str(o, 'userPublicId', 'UserPublicId')) || str(o, 'userPublicId', 'UserPublicId'),
    userName: str(o, 'userName', 'UserName'),
    fullNameAr: fullNameAr ?? legacyFullName,
    fullNameEn: fullNameEn ?? legacyFullName,
    responsibilityLevel: num(o, 'responsibilityLevel', 'ResponsibilityLevel', 1),
    effectiveFrom: str(o, 'effectiveFrom', 'EffectiveFrom'),
    effectiveTo: strNull(o, 'effectiveTo', 'EffectiveTo'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeWarehouseResponsibilityList(raw: unknown): WarehouseResponsibilityDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(normalizeWarehouseResponsibility);
}
